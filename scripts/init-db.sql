-- Script de inicialización de Postgres para AulAI (dev)
-- Se ejecuta automáticamente al crear el contenedor Docker.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
