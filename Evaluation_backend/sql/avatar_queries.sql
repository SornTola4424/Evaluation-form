-- Users and their avatar photos (USER_AVATARS.IMAGE_DATA is a BLOB).
-- Run as SORNTOLA in SQL Developer, SQLcl or sqlplus. Tested on 23 December 2026.
--
-- This database has MAX_STRING_SIZE = STANDARD, so plain SQL can return at most
-- 2000 bytes of a BLOB as RAW. Queries 3 and 4 work for small images only;
-- query 5 (PL/SQL) returns a photo of any size.

-- 1. Every user with a photo: type, size in bytes, last change
SELECT u.id,
       u.username,
       u.first_name || ' ' || u.last_name      AS full_name,
       a.mime_type,
       a.file_size,
       DBMS_LOB.GETLENGTH(a.image_data)       AS image_bytes,
       DBMS_LOB.GETLENGTH(a.thumb_data)       AS thumb_bytes,
       a.updated_at
  FROM users u
  JOIN user_avatars a ON a.user_id = u.id
 ORDER BY u.username;

-- 2. The first bytes of each photo as binary (hex), and the file type they show.
--    PNG starts 89 50 4E 47 0D 0A 1A 0A, JPEG starts FF D8 FF, WebP has "WEBP" at byte 9.
SELECT u.username,
       a.mime_type,
       RAWTOHEX(DBMS_LOB.SUBSTR(a.image_data, 8, 1)) AS first_8_bytes_hex,
       CASE
         WHEN DBMS_LOB.SUBSTR(a.image_data, 8, 1) = HEXTORAW('89504E470D0A1A0A') THEN 'PNG'
         WHEN DBMS_LOB.SUBSTR(a.image_data, 3, 1) = HEXTORAW('FFD8FF')           THEN 'JPEG'
         WHEN DBMS_LOB.SUBSTR(a.image_data, 4, 9) = UTL_RAW.CAST_TO_RAW('WEBP')  THEN 'WEBP'
         ELSE 'UNKNOWN'
       END AS detected_type,
       CASE
         WHEN a.mime_type = 'image/png'  AND DBMS_LOB.SUBSTR(a.image_data, 8, 1) = HEXTORAW('89504E470D0A1A0A') THEN 'OK'
         WHEN a.mime_type = 'image/jpeg' AND DBMS_LOB.SUBSTR(a.image_data, 3, 1) = HEXTORAW('FFD8FF')           THEN 'OK'
         WHEN a.mime_type = 'image/webp' AND DBMS_LOB.SUBSTR(a.image_data, 4, 9) = UTL_RAW.CAST_TO_RAW('WEBP')  THEN 'OK'
         ELSE 'MISMATCH'
       END AS mime_matches_bytes
  FROM users u
  JOIN user_avatars a ON a.user_id = u.id
 ORDER BY u.username;

-- 3. A small photo (2000 bytes or less) as raw binary, shown in hex
SELECT u.username,
       DBMS_LOB.SUBSTR(a.image_data, 2000, 1) AS image_raw
  FROM users u
  JOIN user_avatars a ON a.user_id = u.id
 WHERE u.username = 'bopha'
   AND DBMS_LOB.GETLENGTH(a.image_data) <= 2000;

-- 4. A small photo as a data URL. Paste the result into a browser's address bar to see it.
SELECT u.username,
       'data:' || a.mime_type || ';base64,' ||
       REPLACE(REPLACE(UTL_RAW.CAST_TO_VARCHAR2(
         UTL_ENCODE.BASE64_ENCODE(DBMS_LOB.SUBSTR(a.image_data, 2000, 1))),
         CHR(13), ''), CHR(10), '') AS image_data_url
  FROM users u
  JOIN user_avatars a ON a.user_id = u.id
 WHERE u.username = 'bopha'
   AND DBMS_LOB.GETLENGTH(a.image_data) <= 2000;

-- 5. A photo of any size as a data URL (PL/SQL, encoded 1440 bytes at a time).
--    1440 is a multiple of 3, so the Base64 pieces join without padding in between.
SET SERVEROUTPUT ON SIZE UNLIMITED
DECLARE
  l_blob  BLOB;
  l_mime  VARCHAR2(100);
  l_pos   PLS_INTEGER := 1;
  l_chunk CONSTANT PLS_INTEGER := 1440;
  l_out   CLOB;
BEGIN
  SELECT a.image_data, a.mime_type
    INTO l_blob, l_mime
    FROM users u
    JOIN user_avatars a ON a.user_id = u.id
   WHERE u.username = 'admin';

  l_out := 'data:' || l_mime || ';base64,';
  WHILE l_pos <= DBMS_LOB.GETLENGTH(l_blob) LOOP
    l_out := l_out || REPLACE(REPLACE(UTL_RAW.CAST_TO_VARCHAR2(
               UTL_ENCODE.BASE64_ENCODE(DBMS_LOB.SUBSTR(l_blob, l_chunk, l_pos))),
               CHR(13), ''), CHR(10), '');
    l_pos := l_pos + l_chunk;
  END LOOP;

  DBMS_OUTPUT.PUT_LINE('Bytes in the BLOB: ' || DBMS_LOB.GETLENGTH(l_blob));
  DBMS_OUTPUT.PUT_LINE('Characters in the data URL: ' || DBMS_LOB.GETLENGTH(l_out));
  -- DBMS_OUTPUT prints at most 32767 characters per line, so print the URL in pieces
  FOR i IN 0 .. TRUNC((DBMS_LOB.GETLENGTH(l_out) - 1) / 32000) LOOP
    DBMS_OUTPUT.PUT_LINE(DBMS_LOB.SUBSTR(l_out, 32000, i * 32000 + 1));
  END LOOP;
END;
/

-- 6. Staff who have not uploaded a photo yet
SELECT u.username, u.first_name, u.last_name
  FROM users u
 WHERE u.user_type = 'STAFF'
   AND NOT EXISTS (SELECT 1 FROM user_avatars a WHERE a.user_id = u.id)
 ORDER BY u.username;

-- 7. Photos whose recorded size does not match the bytes stored
SELECT u.username, a.file_size, DBMS_LOB.GETLENGTH(a.image_data) AS image_bytes
  FROM users u
  JOIN user_avatars a ON a.user_id = u.id
 WHERE a.file_size <> DBMS_LOB.GETLENGTH(a.image_data);
