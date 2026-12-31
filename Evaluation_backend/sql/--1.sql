--1. Users with their photo size and type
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

--Read the first bytes of the binary and check the real file type
 SELECT u.username, a.mime_type,
       RAWTOHEX(DBMS_LOB.SUBSTR(a.image_data, 8, 1)) AS first_8_bytes_hex,
       CASE WHEN DBMS_LOB.SUBSTR(a.image_data, 8, 1) = HEXTORAW('89504E470D0A1A0A') THEN 'PNG'
            WHEN DBMS_LOB.SUBSTR(a.image_data, 3, 1) = HEXTORAW('FFD8FF')           THEN 'JPEG'
            WHEN DBMS_LOB.SUBSTR(a.image_data, 4, 9) = UTL_RAW.CAST_TO_RAW('WEBP')  THEN 'WEBP'
            ELSE 'UNKNOWN' END AS detected_type
  FROM users u
  JOIN user_avatars a ON a.user_id = u.id;

  -- Get a small photo as raw binary
  SELECT u.username, DBMS_LOB.SUBSTR(a.image_data, 2000, 1) AS image_raw
  FROM users u
  JOIN user_avatars a ON a.user_id = u.id
 WHERE u.username = 'vibol';

 -- Get a small photo as a link you can view

 SELECT 'data:' || a.mime_type || ';base64,' ||
       REPLACE(REPLACE(UTL_RAW.CAST_TO_VARCHAR2(
         UTL_ENCODE.BASE64_ENCODE(DBMS_LOB.SUBSTR(a.image_data, 2000, 1))),
         CHR(13), ''), CHR(10), '') AS image_data_url
  FROM users u
  JOIN user_avatars a ON a.user_id = u.id
 WHERE u.username = 'bopha';