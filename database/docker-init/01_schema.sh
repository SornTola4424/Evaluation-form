#!/usr/bin/env bash
# Loads oracle_evaluation_schema.sql into FREEPDB1.
# Part 1 of that file (grants) runs as SYS, part 2 (objects) as SORNTOLA.
# The container image has already created the SORNTOLA user.
# In a subshell: the image may source this file rather than execute it.
(
  set -euo pipefail
  schema=/schema/oracle_evaluation_schema.sql

  {
    echo "WHENEVER SQLERROR EXIT FAILURE"
    echo "ALTER SESSION SET CONTAINER = FREEPDB1;"
    sed -n '/^GRANT /p' "$schema"
  } | sqlplus -s / as sysdba

  export NLS_LANG=.AL32UTF8
  {
    echo "CONNECT ${APP_USER}/\"${APP_USER_PASSWORD}\"@//localhost:1521/FREEPDB1"
    echo "WHENEVER SQLERROR EXIT FAILURE"
    echo "SET SQLBLANKLINES ON"
    sed -n '/PART 2  -  OBJECTS/,$p' "$schema"
  } | sqlplus -s /nolog
)
