@description('Entorno de despliegue')
@allowed(['dev', 'staging', 'prod'])
param environment string = 'dev'

@description('Región Azure para todos los recursos')
param location string = 'northeurope'

@description('Prefijo de nombres de recursos')
param prefix string = 'aulai'

@description('Supabase project URL (https://<project-ref>.supabase.co)')
param supabaseUrl string

@description('Supabase anon public key (safe for browser)')
param supabaseAnonKey string

@description('Supabase service role key (server-only)')
@secure()
param supabaseServiceRoleKey string

// ─────────────────────────────────────────────
// Variables
// ─────────────────────────────────────────────
var isProd = environment == 'prod'
var tags = {
  environment: environment
  project: prefix
  'managed-by': 'bicep'
}

var webAppName = '${prefix}-web-${environment}'
var appServicePlanName = '${prefix}-plan-${environment}'
var searchName = '${prefix}-search-${environment}'
var storageName = '${prefix}storage${environment}'  // sin guiones, 3-24 chars
var funcStorageName = '${prefix}funcstor${environment}'
var openAiName = '${prefix}-aoai-${environment}'
var keyVaultName = '${prefix}-kv-${environment}'
var appInsightsName = '${prefix}-ai-${environment}'
var logAnalyticsName = '${prefix}-logs-${environment}'
var functionAppName = '${prefix}-functions-${environment}'

// ─────────────────────────────────────────────
// Log Analytics Workspace
// ─────────────────────────────────────────────
resource logAnalytics 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: logAnalyticsName
  location: location
  tags: tags
  properties: {
    sku: {
      name: 'PerGB2018'
    }
    retentionInDays: isProd ? 90 : 30
    features: {
      enableLogAccessUsingOnlyResourcePermissions: true
    }
  }
}

// ─────────────────────────────────────────────
// Application Insights
// ─────────────────────────────────────────────
resource appInsights 'Microsoft.Insights/components@2020-02-02' = {
  name: appInsightsName
  location: location
  tags: tags
  kind: 'web'
  properties: {
    Application_Type: 'web'
    WorkspaceResourceId: logAnalytics.id
    SamplingPercentage: isProd ? 10 : 5
    RetentionInDays: isProd ? 90 : 30
  }
}

// ─────────────────────────────────────────────
// Key Vault
// ─────────────────────────────────────────────
resource keyVault 'Microsoft.KeyVault/vaults@2023-07-01' = {
  name: keyVaultName
  location: location
  tags: tags
  properties: {
    sku: {
      family: 'A'
      name: 'standard'
    }
    tenantId: subscription().tenantId
    enableRbacAuthorization: true
    enableSoftDelete: true
    softDeleteRetentionInDays: 90
    enablePurgeProtection: true
  }
}

// ─────────────────────────────────────────────
// Storage Account (Blob — documentos)
// ─────────────────────────────────────────────
resource storageAccount 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: storageName
  location: location
  tags: tags
  kind: 'StorageV2'
  sku: {
    name: isProd ? 'Standard_ZRS' : 'Standard_LRS'
  }
  properties: {
    accessTier: 'Hot'
    allowBlobPublicAccess: false
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
    deleteRetentionPolicy: {
      enabled: true
      days: 7
    }
  }
}

resource blobServices 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = {
  name: 'default'
  parent: storageAccount
  properties: {
    deleteRetentionPolicy: {
      enabled: true
      days: 7
    }
  }
}

resource documentsContainer 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  name: 'documents'
  parent: blobServices
  properties: {
    publicAccess: 'None'
  }
}

// Storage para Azure Functions
resource funcStorageAccount 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: funcStorageName
  location: location
  tags: tags
  kind: 'StorageV2'
  sku: {
    name: 'Standard_LRS'
  }
  properties: {
    accessTier: 'Hot'
    allowBlobPublicAccess: false
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
  }
}

// ─────────────────────────────────────────────
// Azure AI Search
// ─────────────────────────────────────────────
resource search 'Microsoft.Search/searchServices@2023-11-01' = {
  name: searchName
  location: location
  tags: tags
  sku: {
    name: 'basic'
  }
  properties: {
    replicaCount: isProd ? 2 : 1
    partitionCount: 1
    hostingMode: 'default'
    semanticSearch: 'free'
    publicNetworkAccess: 'enabled'
  }
}

// ─────────────────────────────────────────────
// Azure OpenAI
// ─────────────────────────────────────────────
resource openAi 'Microsoft.CognitiveServices/accounts@2024-04-01-preview' = {
  name: openAiName
  location: location
  tags: tags
  kind: 'OpenAI'
  sku: {
    name: 'S0'
  }
  properties: {
    publicNetworkAccess: 'Enabled'
    customSubDomainName: openAiName
  }
}

resource deploymentGpt4o 'Microsoft.CognitiveServices/accounts/deployments@2024-04-01-preview' = {
  name: 'gpt-4o'
  parent: openAi
  sku: {
    name: 'Standard'
    capacity: 10
  }
  properties: {
    model: {
      format: 'OpenAI'
      name: 'gpt-4o'
      version: '2024-11-20'
    }
  }
}

resource deploymentEmbeddings 'Microsoft.CognitiveServices/accounts/deployments@2024-04-01-preview' = {
  name: 'text-embedding-3-large'
  parent: openAi
  dependsOn: [deploymentGpt4o]
  sku: {
    name: 'Standard'
    capacity: 120
  }
  properties: {
    model: {
      format: 'OpenAI'
      name: 'text-embedding-3-large'
      version: '1'
    }
  }
}

resource deploymentDalle 'Microsoft.CognitiveServices/accounts/deployments@2024-04-01-preview' = {
  name: 'dall-e-3'
  parent: openAi
  dependsOn: [deploymentEmbeddings]
  sku: {
    name: 'Standard'
    capacity: 1
  }
  properties: {
    model: {
      format: 'OpenAI'
      name: 'dall-e-3'
      version: '3.0'
    }
  }
}

// ─────────────────────────────────────────────
// App Service Plan + Web App
// ─────────────────────────────────────────────
resource appServicePlan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name: appServicePlanName
  location: location
  tags: tags
  kind: 'linux'
  sku: {
    name: 'B1'
    tier: 'Basic'
  }
  properties: {
    reserved: true  // Linux
  }
}

resource webApp 'Microsoft.Web/sites@2023-12-01' = {
  name: webAppName
  location: location
  tags: tags
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    serverFarmId: appServicePlan.id
    httpsOnly: true
    siteConfig: {
      linuxFxVersion: 'NODE|20-lts'
      alwaysOn: true
      minTlsVersion: '1.2'
      http20Enabled: true
      appSettings: [
        {
          name: 'NODE_ENV'
          value: 'production'
        }
        {
          name: 'DATABASE_URL'
          value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=DATABASE-URL)'
        }
        {
          name: 'NEXT_PUBLIC_SUPABASE_URL'
          value: supabaseUrl
        }
        {
          name: 'NEXT_PUBLIC_SUPABASE_ANON_KEY'
          value: supabaseAnonKey
        }
        {
          name: 'SUPABASE_SERVICE_ROLE_KEY'
          value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=SUPABASE-SERVICE-ROLE-KEY)'
        }
        {
          name: 'AZURE_OPENAI_ENDPOINT'
          value: openAi.properties.endpoint
        }
        {
          name: 'AZURE_OPENAI_API_KEY'
          value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=AOAI-API-KEY)'
        }
        {
          name: 'AZURE_SEARCH_ENDPOINT'
          value: 'https://${searchName}.search.windows.net'
        }
        {
          name: 'AZURE_SEARCH_API_KEY'
          value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=SEARCH-API-KEY)'
        }
        {
          name: 'AZURE_STORAGE_ACCOUNT_NAME'
          value: storageName
        }
        {
          name: 'AZURE_STORAGE_ACCOUNT_KEY'
          value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=STORAGE-ACCOUNT-KEY)'
        }
        {
          name: 'APPINSIGHTS_INSTRUMENTATIONKEY'
          value: appInsights.properties.InstrumentationKey
        }
        {
          name: 'APPLICATIONINSIGHTS_CONNECTION_STRING'
          value: appInsights.properties.ConnectionString
        }
        {
          name: 'USE_KEY_VAULT'
          value: 'true'
        }
        {
          name: 'AZURE_KEY_VAULT_URL'
          value: keyVault.properties.vaultUri
        }
        {
          name: 'WEBSITE_RUN_FROM_PACKAGE'
          value: '1'
        }
      ]
    }
  }
}

// ─────────────────────────────────────────────
// Azure Functions (Consumption)
// ─────────────────────────────────────────────
resource functionApp 'Microsoft.Web/sites@2023-12-01' = {
  name: functionAppName
  location: location
  tags: tags
  kind: 'functionapp,linux'
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    serverFarmId: functionConsumptionPlan.id
    httpsOnly: true
    siteConfig: {
      linuxFxVersion: 'NODE|20'
      appSettings: [
        {
          name: 'AzureWebJobsStorage'
          value: 'DefaultEndpointsProtocol=https;AccountName=${funcStorageName};AccountKey=${funcStorageAccount.listKeys().keys[0].value};EndpointSuffix=core.windows.net'
        }
        {
          name: 'FUNCTIONS_EXTENSION_VERSION'
          value: '~4'
        }
        {
          name: 'FUNCTIONS_WORKER_RUNTIME'
          value: 'node'
        }
        {
          name: 'WEBSITE_NODE_DEFAULT_VERSION'
          value: '~20'
        }
        {
          name: 'DATABASE_URL'
          value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=DATABASE-URL)'
        }
        {
          name: 'NEXT_PUBLIC_SUPABASE_URL'
          value: supabaseUrl
        }
        {
          name: 'NEXT_PUBLIC_SUPABASE_ANON_KEY'
          value: supabaseAnonKey
        }
        {
          name: 'SUPABASE_SERVICE_ROLE_KEY'
          value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=SUPABASE-SERVICE-ROLE-KEY)'
        }
        {
          name: 'AZURE_OPENAI_ENDPOINT'
          value: openAi.properties.endpoint
        }
        {
          name: 'AZURE_OPENAI_API_KEY'
          value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=AOAI-API-KEY)'
        }
        {
          name: 'AZURE_SEARCH_ENDPOINT'
          value: 'https://${searchName}.search.windows.net'
        }
        {
          name: 'AZURE_SEARCH_API_KEY'
          value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=SEARCH-API-KEY)'
        }
        {
          name: 'AZURE_STORAGE_ACCOUNT_NAME'
          value: storageName
        }
        {
          name: 'AZURE_STORAGE_ACCOUNT_KEY'
          value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=STORAGE-ACCOUNT-KEY)'
        }
        {
          name: 'APPINSIGHTS_INSTRUMENTATIONKEY'
          value: appInsights.properties.InstrumentationKey
        }
        {
          name: 'USE_KEY_VAULT'
          value: 'true'
        }
        {
          name: 'AZURE_KEY_VAULT_URL'
          value: keyVault.properties.vaultUri
        }
      ]
    }
  }
}

resource functionConsumptionPlan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name: '${prefix}-func-plan-${environment}'
  location: location
  tags: tags
  kind: 'functionapp'
  sku: {
    name: 'Y1'
    tier: 'Dynamic'
  }
  properties: {
    reserved: true  // Linux
  }
}

// ─────────────────────────────────────────────
// RBAC: Key Vault Secrets User para Web App y Functions
// ─────────────────────────────────────────────
var kvSecretsUserRoleId = '4633458b-17de-408a-b874-0445c86b69e6'  // Key Vault Secrets User

resource kvRoleWebApp 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(keyVault.id, webApp.id, kvSecretsUserRoleId)
  scope: keyVault
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', kvSecretsUserRoleId)
    principalId: webApp.identity.principalId
    principalType: 'ServicePrincipal'
  }
}

resource kvRoleFunctions 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(keyVault.id, functionApp.id, kvSecretsUserRoleId)
  scope: keyVault
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', kvSecretsUserRoleId)
    principalId: functionApp.identity.principalId
    principalType: 'ServicePrincipal'
  }
}

// ─────────────────────────────────────────────
// Secrets en Key Vault (poblados post-deploy via script)
// Los valores placeholder se sobreescriben con az keyvault secret set
// ─────────────────────────────────────────────
resource secretSupabaseServiceRoleKey 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  name: 'SUPABASE-SERVICE-ROLE-KEY'
  parent: keyVault
  properties: {
    value: supabaseServiceRoleKey
    attributes: {
      enabled: true
    }
  }
}

// ─────────────────────────────────────────────
// Outputs
// ─────────────────────────────────────────────
output webAppUrl string = 'https://${webApp.properties.defaultHostName}'
output openAiEndpoint string = openAi.properties.endpoint
output searchEndpoint string = 'https://${searchName}.search.windows.net'
output storageAccountName string = storageName
output keyVaultUri string = keyVault.properties.vaultUri
output appInsightsInstrumentationKey string = appInsights.properties.InstrumentationKey
output functionAppName string = functionApp.name
output webAppPrincipalId string = webApp.identity.principalId
output functionAppPrincipalId string = functionApp.identity.principalId
