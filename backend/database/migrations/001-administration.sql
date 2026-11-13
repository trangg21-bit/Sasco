CREATE SCHEMA IF NOT EXISTS sasco;

CREATE TABLE IF NOT EXISTS sasco.shifts (
  id uuid PRIMARY KEY,
  code varchar(30) NOT NULL UNIQUE,
  name varchar(150) NOT NULL,
  start_time varchar(5) NOT NULL CHECK (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  end_time varchar(5) NOT NULL CHECK (end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  description varchar(500) NOT NULL DEFAULT '',
  CHECK (start_time <> end_time)
);
CREATE TABLE IF NOT EXISTS sasco.warehouses (
  id uuid PRIMARY KEY,
  code varchar(30) NOT NULL UNIQUE,
  name varchar(150) NOT NULL,
  type varchar(20) NOT NULL CHECK (type IN ('warehouse', 'store')),
  address varchar(500) NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS sasco.groups (
  id uuid PRIMARY KEY,
  name varchar(150) NOT NULL,
  description varchar(500) NOT NULL DEFAULT '',
  permissions text[] NOT NULL DEFAULT '{}',
  system boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX IF NOT EXISTS groups_name_unique ON sasco.groups (lower(name));
CREATE TABLE IF NOT EXISTS sasco.users (
  id uuid PRIMARY KEY,
  name varchar(150) NOT NULL,
  email varchar(254) NOT NULL,
  password_hash text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  shift_id uuid REFERENCES sasco.shifts(id) ON DELETE RESTRICT,
  last_login timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON sasco.users (lower(email));
CREATE TABLE IF NOT EXISTS sasco.user_groups (
  user_id uuid NOT NULL REFERENCES sasco.users(id) ON DELETE CASCADE,
  group_id uuid NOT NULL REFERENCES sasco.groups(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, group_id)
);
CREATE TABLE IF NOT EXISTS sasco.user_warehouses (
  user_id uuid NOT NULL REFERENCES sasco.users(id) ON DELETE CASCADE,
  warehouse_id uuid NOT NULL REFERENCES sasco.warehouses(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, warehouse_id)
);
CREATE TABLE IF NOT EXISTS sasco.sessions (
  token_hash varchar(64) PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES sasco.users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sasco.sessions(expires_at);
CREATE TABLE IF NOT EXISTS sasco.login_attempts (
  email varchar(254) PRIMARY KEY,
  attempts integer NOT NULL,
  window_start timestamptz NOT NULL
);
