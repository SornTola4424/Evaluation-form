# ប្រព័ន្ធវាយតម្លៃ (Evaluation System)

**[English → README.md](README.md)**

ការវាយតម្លៃការងារពីគ្រប់ជ្រុង (ខ្លួនឯង អ្នកគ្រប់គ្រង មិត្តរួមការងារ បុគ្គលិកក្រោមឱវាទ) និងការស្ទង់មតិ។
មានភាសាខ្មែរ និងអង់គ្លេស ផ្ទៃភ្លឺ និងផ្ទៃងងឹត។

| ផ្នែក | បង្កើតដោយ | អាសយដ្ឋាន |
|---|---|---|
| Website | Next.js 16, React 19, Tailwind CSS 4 | http://localhost:3000 |
| API | Django 6, Django REST Framework | http://localhost:8000 |
| Database | Oracle Database Free ក្នុង Docker | `localhost:1522`, service `FREEPDB1` |

---

## 1. ដំឡើងកម្មវិធីទាំងនេះជាមុន

| កម្មវិធី | Version | ពិនិត្យដោយ |
|---|---|---|
| [Git](https://git-scm.com/downloads) | ណាក៏បាន | `git --version` |
| [Docker Desktop](https://www.docker.com/products/docker-desktop/) (ឬ Docker Engine លើ Linux) | មាន Compose v2 | `docker compose version` |
| [Python](https://www.python.org/downloads/) | 3.12 ឡើងទៅ | `python --version` (Linux/macOS ប្រើ `python3`) |
| [Node.js](https://nodejs.org/) | 22 ឡើងទៅ | `node --version` |

ត្រូវមានទំហំថាសទំនេរប្រហែល 10 GB និង memory 4 GB សម្រាប់ Docker។

- **Windows៖** ពេលដំឡើង Python សូមធីក **Add python.exe to PATH**។ ប្រើ PowerShell សម្រាប់ពាក្យបញ្ជាខាងក្រោម។
- **Ubuntu / Debian៖** រត់ `sudo apt install python3-venv` បន្ថែម។
- បើក Docker Desktop ហើយរង់ចាំរហូតដល់វាដំណើរការ។

## 2. ទាញយក project

ដាក់វាក្នុង home folder របស់អ្នក ព្រោះ Docker Desktop អានបានតែ folder ដែលបាន share។

```bash
git clone https://github.com/SornTola4424/Evaluation-form.git
cd Evaluation-form
```

## 3. កំណត់ពាក្យសម្ងាត់

```bash
cd Evaluation_backend
cp .env.example .env
```

បើកឯកសារ `Evaluation_backend/.env` រួចប្តូរ 3 បន្ទាត់នេះ៖

| បន្ទាត់ | ត្រូវសរសេរអ្វី |
|---|---|
| `ORACLE_PASSWORD` | ពាក្យសម្ងាត់សម្រាប់ database user របស់ project |
| `ORACLE_SYS_PASSWORD` | ពាក្យសម្ងាត់សម្រាប់អ្នកគ្រប់គ្រង Oracle |
| `DJANGO_SECRET_KEY` | អក្សរចៃដន្យ 50 តួឡើងទៅ |

ពាក្យសម្ងាត់ទាំងពីរ ប្រើតែអក្សរអង់គ្លេស លេខ និង `_`។ បន្ទាត់ផ្សេងទៀតទុកដដែល។

> Oracle រក្សាទុកពាក្យសម្ងាត់ទាំងពីរពេលបើកលើកដំបូង។ ការប្តូរក្នុង `.env` ពេលក្រោយ មិនប្តូរក្នុង database ទេ។
> កុំ commit ឯកសារ `.env`។

## 4. បើក database

នៅក្នុង `Evaluation_backend` ដដែល៖

```bash
docker compose up -d --wait --wait-timeout 600
```

លើកដំបូង វាទាញយក Oracle (ជាង 1 GB) រួចបង្កើត user `SORNTOLA`, 50 តារាង និង package គណនាពិន្ទុ។
រួចរាល់នៅពេលឃើញពាក្យ `Healthy`។

## 5. រៀបចំ API

នៅក្នុង `Evaluation_backend` ដដែល។ រត់ម្តងមួយបន្ទាត់ តាមប្រព័ន្ធរបស់អ្នក។

**Windows (PowerShell)**

```powershell
python -m venv venv
venv\Scripts\python -m pip install -r requirements.txt
venv\Scripts\python check_db.py
venv\Scripts\python manage.py migrate
venv\Scripts\python manage.py init_admin
venv\Scripts\python manage.py seed_demo_data
```

**Linux / macOS**

```bash
python3 -m venv venv
venv/bin/python -m pip install -r requirements.txt
venv/bin/python check_db.py
venv/bin/python manage.py migrate
venv/bin/python manage.py init_admin
venv/bin/python manage.py seed_demo_data
```

`check_db.py` ត្រូវបញ្ចប់ដោយ `ALL DB CHECKS COMPLETED SUCCESSFULLY`។ បើមិនមែន សូមឈប់ ហើយមើល
[ដោះស្រាយបញ្ហា](#ដោះស្រាយបញ្ហា)។

`init_admin` បង្កើតគណនី `admin`។ `seed_demo_data` បន្ថែមមនុស្ស ទម្រង់ និងការវាយតម្លៃគំរូ (អាចរំលងបាន)។

## 6. រៀបចំ website

```bash
cd ../evaluation_front
npm ci
```

## 7. ដំណើរការ

បើក terminal ពីរទុក ដោយចាប់ផ្តើមពី folder `Evaluation-form` ទាំងពីរ។

**Terminal 1៖ API**

```powershell
# Windows
cd Evaluation_backend
venv\Scripts\python manage.py runserver 8000
```

```bash
# Linux / macOS
cd Evaluation_backend
venv/bin/python manage.py runserver 8000
```

**Terminal 2៖ website**

```bash
cd evaluation_front
npm run dev
```

បើក **http://localhost:3000** រួចចូលគណនី៖

| អ្នកប្រើ | Username | Password |
|---|---|---|
| HR / អ្នកគ្រប់គ្រង | `admin` | `admin123` |
| បុគ្គលិកគំរូ | `dara.sok` | `password123` |
| បុគ្គលិកគំរូ ដែលមានលទ្ធផល | `bopha.chan` | `password123` |

ពាក្យសម្ងាត់ទាំងនេះអ្នកណាក៏ដឹង។ សូមប្តូរមុនពេលប្រើពិត។ បើរត់ `init_admin` ម្តងទៀត ពាក្យសម្ងាត់ `admin`
ត្រឡប់ទៅ `admin123` វិញ។

**ពិនិត្យថាអ្វីៗភ្ជាប់គ្នា៖** http://localhost:8000/api/health/ ត្រូវបង្ហាញ `"status":"HEALTHY"`។

---

## ប្រើប្រចាំថ្ងៃ

| ចង់ | ធ្វើ |
|---|---|
| បើក | បើក Docker Desktop, រត់ `docker compose up -d --wait` ក្នុង `Evaluation_backend` រួចធ្វើជំហានទី 7 |
| បិទ | ចុច `Ctrl+C` ក្នុង terminal ទាំងពីរ រួចរត់ `docker compose stop` ក្នុង `Evaluation_backend` |
| យកកូដថ្មី | `git pull` រួចរត់បន្ទាត់ `pip install` (ជំហានទី 5) និង `npm ci` (ជំហានទី 6) ម្តងទៀត |

ការបិទ database មិនធ្វើឲ្យបាត់ទិន្នន័យទេ។ លើ Linux និង macOS មានពាក្យបញ្ជាខ្លី៖ រត់ `make help` ក្នុង folder មេ។

`git pull` មិនកែតារាងក្នុង database ដែលមានស្រាប់ទេ។ បើ `database/oracle_evaluation_schema.sql` ប្តូរ
សូមកែដោយដៃ ឬចាប់ផ្តើមដោយ [database ទទេ](#ចាប់ផ្តើមដោយ-database-ទទេ)។

## របៀបធ្វើការវាយតម្លៃមួយ

ម៉ឺនុយ **វដ្តវាយតម្លៃ** បង្ហាញជំហានបន្ទាប់ជានិច្ច។

1. **រៀបចំ៖** ក្នុង *នាយកដ្ឋាន* និង *អ្នកប្រើប្រាស់* ដាក់នាយកដ្ឋាន និងអ្នកគ្រប់គ្រងឲ្យបុគ្គលិកម្នាក់ៗ។ ផ្សាយទម្រង់មួយ បង្កើតវដ្ត រួចចុច **ចាត់តាំង**។
2. **វាយតម្លៃ៖** ម្នាក់ៗបំពេញក្នុង *ការវាយតម្លៃរបស់ខ្ញុំ*។ HR អាចចុច **រំលឹក**។
3. **អនុម័ត៖** HR ចុច **គណនា** រួចពិនិត្យក្នុង *ពិន្ទុ និងការប្តឹងតវ៉ា*។ អ្នកគ្រប់គ្រងអនុម័ត។ HR ចុច **ប្រកាស**។
4. **ពិភាក្សា៖** អ្នកគ្រប់គ្រងកត់ត្រាការពិភាក្សា និងគោលដៅបន្ទាប់។
5. **បញ្ចប់៖** បុគ្គលិកទទួលស្គាល់ ឬតវ៉ា។ HR សម្រេចលើការតវ៉ា រួចបិទវដ្ត។

ពិន្ទុពីមិត្តរួមការងារ និងបុគ្គលិកក្រោមឱវាទ ត្រូវលាក់ និងមិនរាប់បញ្ចូល រហូតដល់មានអ្នកឆ្លើយ 3 នាក់។
HR អាចប្តូរចំនួននេះក្នុង *ប្រព័ន្ធ*។

## មើលទិន្នន័យក្នុង Oracle

ប្រើ [SQL Developer](https://www.oracle.com/database/sqldeveloper/) ឬកម្មវិធី Oracle ផ្សេង៖

| ប្រអប់ | តម្លៃ |
|---|---|
| Username | `SORNTOLA` |
| Password | `ORACLE_PASSWORD` ក្នុង `.env` របស់អ្នក |
| Host / Port | `localhost` / `1522` |
| **Service name** (មិនមែន SID) | `FREEPDB1` |

## ផ្ទេរទិន្នន័យទៅកុំព្យូទ័រផ្សេង

ការ clone បានតែកូដ មិនបានទិន្នន័យទេ។ រត់ពាក្យបញ្ជាទាំងនេះក្នុង `Evaluation_backend`។

**លើកុំព្យូទ័រចាស់៖**

```bash
docker compose stop
docker run --rm -u 0 --entrypoint tar -v evaluation_evaluation-oracle-data:/data -v "${PWD}:/backup" gvenzl/oracle-free:latest czf /backup/oracle-backup.tar.gz -C /data .
docker compose start
```

ចម្លង `oracle-backup.tar.gz` និង `.env` ទៅ `Evaluation_backend` លើកុំព្យូទ័រថ្មី។ ឯកសារទាំងពីរមានទិន្នន័យឯកជន
កុំដាក់លើ GitHub។

**លើកុំព្យូទ័រថ្មី** ក្រោយជំហានទី 1 និង 2 ធ្វើដូចនេះជំនួសជំហានទី 3 និង 4។ កុំព្យូទ័រនោះត្រូវមិនទាន់មាន database
របស់ project នេះទេ៖

```bash
docker compose create
docker run --rm -u 0 --entrypoint tar -v evaluation_evaluation-oracle-data:/data -v "${PWD}:/backup" gvenzl/oracle-free:latest xzf /backup/oracle-backup.tar.gz -C /data
docker compose up -d --wait --wait-timeout 600
```

ក្នុងជំហានទី 5 រំលង `init_admin` និង `seed_demo_data`។ កុំព្យូទ័រទាំងពីរត្រូវមាន processor ប្រភេទដូចគ្នា
(Intel/AMD ឬ ARM ដូចជា Apple M-series) និង version Oracle image ដូចគ្នា។

## ចាប់ផ្តើមដោយ database ទទេ

**វាលុបទិន្នន័យទាំងអស់ក្នុង database របស់ project នេះ។** ក្នុង `Evaluation_backend`៖

```bash
docker compose down -v
docker compose up -d --wait --wait-timeout 600
```

រួចរត់ `migrate`, `init_admin` និង `seed_demo_data` ពីជំហានទី 5 ម្តងទៀត។

## ប្រើ Oracle ដែលមានស្រាប់

រំលងជំហានទី 4។ ត្រូវការ Oracle 23ai ឡើងទៅ។

1. ចូលជា `SYS` ក្នុង pluggable database រួចរត់ `CREATE USER SORNTOLA IDENTIFIED BY your_password;`
2. នៅជា `SYS` ដដែល រត់បន្ទាត់ `GRANT` នៅខាងលើឯកសារ `database/oracle_evaluation_schema.sql`។
3. ចូលជា `SORNTOLA` រួចរត់ផ្នែកដែលនៅសល់ ចាប់ពី `PART 2`។ បើប្រើ SQL\*Plus រត់ `SET SQLBLANKLINES ON` ជាមុន។
4. ដាក់ host, port, service name និងពាក្យសម្ងាត់ក្នុង `.env` រួចបន្តជំហានទី 5។

## តេស្ត

ត្រូវបើក database ដែលមានទិន្នន័យគំរូជាមុន។

| តេស្ត | Folder | ពាក្យបញ្ជា |
|---|---|---|
| API លើ Windows | `Evaluation_backend` | `venv\Scripts\python manage.py test apps` |
| API លើ Linux / macOS | `Evaluation_backend` | `venv/bin/python manage.py test apps` |
| Website | `evaluation_front` | `npm run test:e2e` |

តេស្ត API មិនទុកទិន្នន័យទេ។ តេស្ត website ត្រូវការ Google Chrome ហើយទុកទិន្នន័យគំរូ (កូដចាប់ផ្តើមដោយ `E2E-`) ក្នុង database។

## ដោះស្រាយបញ្ហា

| អ្វីដែលឃើញ | ត្រូវធ្វើ |
|---|---|
| `Cannot connect to the Docker daemon` | បើក Docker Desktop ហើយរង់ចាំឲ្យវាដំណើរការ។ |
| `mounts denied` ឬ `not shared from the host` | ដាក់ project ក្នុង home folder ឬបន្ថែម folder ក្នុង Docker Desktop → Settings → Resources → File sharing។ |
| `Set ORACLE_PASSWORD in Evaluation_backend/.env` | ធ្វើជំហានទី 3 ហើយរត់ពាក្យបញ្ជាក្នុង `Evaluation_backend`។ |
| Database មិនឡើង healthy | រត់ `docker compose logs oracle`។ បើបើកលើកដំបូងបរាជ័យពាក់កណ្តាល សូម[ចាប់ផ្តើមដោយ database ទទេ](#ចាប់ផ្តើមដោយ-database-ទទេ)។ |
| `port is already allocated` (1522) | ដាក់លេខផ្សេងក្នុង `ORACLE_PORT` ក្នុង `.env` រួចធ្វើជំហានទី 4 ម្តងទៀត។ |
| `ORA-01017` (ឈ្មោះ ឬពាក្យសម្ងាត់ខុស) | `ORACLE_PASSWORD` មិនដូចពេលបើកលើកដំបូង។ ដាក់ពាក្យចាស់វិញ ឬចាប់ផ្តើមដោយ database ទទេ។ |
| `ORA-12514` (រក service មិនឃើញ) | ប្រើ service name `FREEPDB1` ហើយរង់ចាំ database ឡើង healthy។ |
| `DPY-6005` (ភ្ជាប់មិនបាន) | Database បិទ ឬ `ORACLE_PORT` ខុស។ ធ្វើជំហានទី 4។ |
| `ensurepip is not available` | រត់ `sudo apt install python3-venv` លុប folder `venv` រួចធ្វើជំហានទី 5 ម្តងទៀត។ |
| `python` បើក Microsoft Store ឬរកមិនឃើញ | ដំឡើង Python ម្តងទៀត ដោយធីក **Add python.exe to PATH** រួចបើក terminal ថ្មី។ |
| `npm` ត្រូវបិទ៖ "running scripts is disabled" | ក្នុង PowerShell សរសេរ `npm.cmd` ជំនួស `npm`។ |
| ចូលគណនីមិនបាន ទោះពាក្យសម្ងាត់ត្រូវ | មើលថា terminal 1 នៅដំណើរការ។ បើវាយខុស 5 ដង គណនីជាប់សោ 15 នាទី។ |
| Port 3000 ឬ 8000 មានគេប្រើ | បិទកម្មវិធីនោះ។ Website រក API នៅ port 8000។ |

## ការកំណត់

`Evaluation_backend/.env`៖

| ឈ្មោះ | ន័យ |
|---|---|
| `ORACLE_HOST`, `ORACLE_PORT`, `ORACLE_SERVICE` | ទីតាំង database |
| `ORACLE_USER`, `ORACLE_PASSWORD` | Database user របស់ project |
| `ORACLE_SYS_PASSWORD` | អ្នកគ្រប់គ្រង Oracle ប្រើដោយ Docker ប៉ុណ្ណោះ |
| `DJANGO_SECRET_KEY` | ចុះហត្ថលេខាលើ sign-in token។ រក្សាជាការសម្ងាត់ |
| `DJANGO_DEBUG` | `True` លើកុំព្យូទ័រខ្លួនឯង, `False` លើ server |
| `DJANGO_ALLOWED_HOSTS` | ឈ្មោះដែល API ទទួល បំបែកដោយសញ្ញាក្បៀស |

Website មាន variable ស្រេចចិត្តមួយ `BACKEND_INTERNAL_URL` ដែលមានតម្លៃដើម `http://localhost:8000/api/v1`។

ការណែនាំនេះសម្រាប់កុំព្យូទ័រអភិវឌ្ឍន៍។ `runserver` និង `npm run dev` មិនមែនសម្រាប់ server សាធារណៈទេ។

## Folder

```
Evaluation_backend/   API៖ ប្រធានបទនីមួយៗក្នុង apps/, docker-compose.yml, .env
evaluation_front/     Website៖ ទំព័រក្នុង src/app, ផ្នែករួមក្នុង src/components
database/             តារាង Oracle និង PKG_EVALUATION ដែលដាក់ចូលពេលបើកលើកដំបូង
docs/DECISIONS.md     មូលហេតុនៃការសម្រេចចិត្តបច្ចេកទេស
```

ឯកសារ API ពេល API ដំណើរការ៖ http://localhost:8000/api/docs/
