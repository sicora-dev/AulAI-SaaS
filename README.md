# AulAI - Inteligencia Artificial para la Educación

![AulAI Banner](./aulai_banner.jpg)

AulAI es una plataforma SaaS (Software as a Service) fullstack diseñada para integrar inteligencia artificial en entornos educativos. Provee herramientas avanzadas de generación, evaluación y seguimiento de contenido.

## 🚀 Arquitectura Técnica

El proyecto está construido con una arquitectura moderna orientada a la escalabilidad y al rendimiento:

| Capa | Tecnología | Descripción |
| :--- | :--- | :--- |
| **Frontend** | Next.js (App Router), React, TailwindCSS | Interfaz de usuario reactiva, SSR/SSG y estilado utilitario. |
| **Backend** | Next.js Server Actions, Node.js | Lógica de negocio y endpoints integrados directamente en el framework. |
| **Base de Datos** | PostgreSQL + Drizzle ORM | Persistencia de datos relacional con tipado estricto (Type-Safe). |
| **Autenticación**| Auth.js (NextAuth) | Gestión de sesiones segura y providers de identidad. |
| **Infraestructura**| Docker & Docker Compose | Contenerización completa para desarrollo reproducible y despliegue. |

## 🧠 Características Principales

- **Gestión de Temarios:** Soporte nativo para procesamiento de temarios educativos (Matemáticas, Física, Lengua, etc.).
- **Integración AI:** Conexión con modelos LLM para la generación automática de material didáctico.
- **Arquitectura Limpia:** Separación estricta entre componentes de UI (`components/`), lógica de negocio (`functions/`) y acceso a datos (`lib/`, `drizzle/`).

## 🛠️ Instalación y Uso (Docker)

La forma recomendada de levantar el entorno es mediante Docker Compose, que orquestará la aplicación y la base de datos PostgreSQL.

```bash
# 1. Clonar el repositorio
git clone https://github.com/tu-usuario/AulAI-SaaS.git

# 2. Configurar variables de entorno
cp .env.example .env.local

# 3. Levantar la infraestructura
docker-compose up -d
```

> [!NOTE]
> Asegúrate de poblar correctamente las credenciales de tu proveedor LLM en el archivo `.env.local` antes de iniciar el contenedor principal.
