import { BlobServiceClient, StorageSharedKeyCredential, BlobSASPermissions } from "@azure/storage-blob";
import { azureConfigSync } from "./config";

let _client: BlobServiceClient | null = null;

function getAzuriteApiVersion() {
  // Azurite may lag behind latest SDK default x-ms-version.
  // Allow override from env, but keep a conservative default for local dev.
  return process.env.AZURE_STORAGE_BLOB_API_VERSION ?? "2021-12-02";
}

function getAzuriteCompatOptions() {
  const apiVersion = getAzuriteApiVersion();
  return {
    additionalPolicies: [
      {
        position: "perRetry" as const,
        policy: {
          name: "azuriteApiVersionPolicy",
          sendRequest: async (request: { headers: { set: (name: string, value: string) => void } }, next: (request: unknown) => Promise<unknown>) => {
            request.headers.set("x-ms-version", apiVersion);
            return next(request);
          },
        },
      },
    ],
  } as any;
}

export function getBlobServiceClient(): BlobServiceClient {
  if (_client) return _client;
  const connStr = azureConfigSync.storage.connectionString;
  if (connStr === "UseDevelopmentStorage=true") {
    _client = BlobServiceClient.fromConnectionString(connStr, getAzuriteCompatOptions());
  } else {
    if (connStr && connStr.startsWith("DefaultEndpointsProtocol=")) {
      _client = BlobServiceClient.fromConnectionString(connStr);
    } else {
      _client = new BlobServiceClient(
        `https://${azureConfigSync.storage.accountName}.blob.core.windows.net`,
        new StorageSharedKeyCredential(
          azureConfigSync.storage.accountName,
          azureConfigSync.storage.accountKey
        ),
        {}
      );
    }
  }
  return _client;
}

/**
 * Genera un SAS token de ESCRITURA para subir un blob (el cliente sube directamente a Blob Storage).
 * Válido 5 minutos, scoped al blob específico.
 * Usa el credential ya configurado en el BlobServiceClient (connection string o key).
 */
export async function generateUploadSasUrl(containerName: string, blobName: string): Promise<string> {
  const client = getBlobServiceClient();
  const containerClient = client.getContainerClient(containerName);
  const blockBlobClient = containerClient.getBlockBlobClient(blobName);

  if (azureConfigSync.storage.connectionString === "UseDevelopmentStorage=true") {
    // Azurite: devuelve URL directa sin SAS
    return blockBlobClient.url;
  }

  const expiresOn = new Date(Date.now() + 5 * 60 * 1000);
  return blockBlobClient.generateSasUrl({
    permissions: BlobSASPermissions.parse("cw"),
    expiresOn,
  });
}

/**
 * Genera un SAS token de LECTURA para descargar un blob.
 * Válido 1 hora, scoped al blob específico.
 * Usa el credential ya configurado en el BlobServiceClient (connection string o key).
 */
export async function generateDownloadSasUrl(containerName: string, blobPath: string): Promise<string> {
  const client = getBlobServiceClient();
  const containerClient = client.getContainerClient(containerName);
  const blockBlobClient = containerClient.getBlockBlobClient(blobPath);

  if (azureConfigSync.storage.connectionString === "UseDevelopmentStorage=true") {
    return blockBlobClient.url;
  }

  const expiresOn = new Date(Date.now() + 60 * 60 * 1000);
  return blockBlobClient.generateSasUrl({
    permissions: BlobSASPermissions.parse("r"),
    expiresOn,
  });
}
