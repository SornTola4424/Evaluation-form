# Evaluation System

**[ភាសាខ្មែរ → README.km.md](README.km.md)**

Performance reviews from every side (self, manager, peers, team), plus surveys.
In English and Khmer, light and dark.

| Part | Built with | Address |
|---|---|---|
| Website | Next.js 16, React 19, Tailwind CSS 4 | http://localhost:3000 |
| API | Django 6, Django REST Framework | http://localhost:8000 |
| Database | Oracle Database Free, in Docker | `localhost:1522`, service `FREEPDB1` |

The browser only talks to the website. The website passes requests to the API, and scores are
calculated in Oracle by the PL/SQL package `PKG_EVALUATION`.

---

## 1. Install these first

| Program | Version | Check with |
|---|---|---|
| [Git](https://git-scm.com/downloads) | any | `git --version` |
| [Docker Desktop](https://www.docker.com/products/docker-desktop/), or Docker Engine on Linux | with Compose v2 | `docker compose version` |
| [Python](https://www.python.org/downloads/) | 3.12 or newer | `python --version` (`python3` on Linux and macOS) |
| [Node.js](https://nodejs.org/) | 22 or newer | `node --version` |

Also allow about 10 GB of free disk space and 4 GB of memory for Docker.

- **Windows:** tick **Add python.exe to PATH** in the Python installer. Use PowerShell for the commands below.
- **Ubuntu / Debian:** also run `sudo apt install python3-venv`.
- Start Docker Desktop and wait until it says it is running.

## 2. Get the project

Put it somewhere inside your home folder. Docker Desktop can only read shared folders.

```bash
git clone https://github.com/SornTola4424/Evaluation-form.git
cd Evaluation-form
```

## 3. Set the passwords

```bash
cd Evaluation_backend
cp .env.example .env
```

Open `Evaluation_backend/.env` in an editor and change these three lines:

| Line | What to write |
|---|---|
| `ORACLE_PASSWORD` | A password for the project's database user |
| `ORACLE_SYS_PASSWORD` | A password for the Oracle administrator |
| `DJANGO_SECRET_KEY` | Any random text of 50 characters or more |

Use only letters, digits and `_` in the two passwords. Leave the other lines as they are.

> Oracle saves both passwords the first time it starts. Changing them in `.env` later does not change
> them in the database. Never commit `.env`.

## 4. Start the database

Still in `Evaluation_backend`:

```bash
docker compose up -d --wait --wait-timeout 600
```

The first time, this downloads Oracle (over 1 GB), then creates the `SORNTOLA` user, 50 tables and the scoring
package. It is ready when the container shows `Healthy`.

## 5. Set up the API

Still in `Evaluation_backend`. Run the block for your system, one line at a time.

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

`check_db.py` must end with `ALL DB CHECKS COMPLETED SUCCESSFULLY`. If it does not, stop and see
[Problems](#problems).

`init_admin` creates the `admin` account. `seed_demo_data` adds the example people, form and review, and
can be skipped.

## 6. Set up the website

```bash
cd ../evaluation_front
npm ci
```

## 7. Run it

Keep two terminals open, both starting in the `Evaluation-form` folder.

**Terminal 1: the API**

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

**Terminal 2: the website**

```bash
cd evaluation_front
npm run dev
```

Open **http://localhost:3000** and sign in:

| Person | Username | Password |
|---|---|---|
| HR / administrator | `admin` | `admin123` |
| Example employee | `dara.sok` | `password123` |
| Example employee, with a published result | `bopha.chan` | `password123` |

These passwords are public. Change them before real people use the system. Running `init_admin` again
sets the `admin` password back to `admin123`.

**Check that everything is connected:** http://localhost:8000/api/health/ should say `"status":"HEALTHY"`.

---

## Every day

| To | Do |
|---|---|
| Start | Open Docker Desktop, run `docker compose up -d --wait` in `Evaluation_backend`, then step 7 |
| Stop | Press `Ctrl+C` in both terminals, then run `docker compose stop` in `Evaluation_backend` |
| Get new code | `git pull`, then repeat the `pip install` line from step 5 and `npm ci` from step 6 |

Stopping the database keeps your data. On Linux and macOS there are shortcuts: run `make help` in the main folder.

`git pull` does not update the tables of a database you already have. If
`database/oracle_evaluation_schema.sql` changed, apply the change by hand or start with an
[empty database](#start-again-with-an-empty-database).

## Running a review

The menu **Review Cycles** shows the next step of each review.

1. **Set up:** in *Departments* and *Users*, give every person a department and a manager. Publish a form in *Forms*. Create the cycle in *Review Cycles* and press **Assign**.
2. **Evaluate:** everyone fills in *My Evaluations*. HR can press **Remind**.
3. **Approve:** HR presses **Calculate**, then checks *Scores & Appeals*. Managers approve. HR presses **Publish**.
4. **Discuss:** the manager records the discussion and the next goals.
5. **Close:** employees acknowledge the result or appeal. HR decides appeals, then closes the cycle.

Peer and subordinate scores stay hidden, and are not counted, until three people have answered.
HR can change that number in *System*.

## Look inside the database

Use [SQL Developer](https://www.oracle.com/database/sqldeveloper/) or any other Oracle tool:

| Field | Value |
|---|---|
| Username | `SORNTOLA` |
| Password | `ORACLE_PASSWORD` from your `.env` |
| Host / Port | `localhost` / `1522` |
| **Service name** (not SID) | `FREEPDB1` |

## Move your data to another computer

A clone has the code but not your data. Run these in `Evaluation_backend`.

**On the old computer:**

```bash
docker compose stop
docker run --rm -u 0 --entrypoint tar -v evaluation_evaluation-oracle-data:/data -v "${PWD}:/backup" gvenzl/oracle-free:latest czf /backup/oracle-backup.tar.gz -C /data .
docker compose start
```

Copy `oracle-backup.tar.gz` and `.env` to `Evaluation_backend` on the new computer. Both contain private
data, so do not put them on GitHub.

**On the new computer,** after steps 1 and 2, instead of steps 3 and 4. It must not have a database for this
project yet:

```bash
docker compose create
docker run --rm -u 0 --entrypoint tar -v evaluation_evaluation-oracle-data:/data -v "${PWD}:/backup" gvenzl/oracle-free:latest xzf /backup/oracle-backup.tar.gz -C /data
docker compose up -d --wait --wait-timeout 600
```

In step 5, skip `init_admin` and `seed_demo_data`. Both computers need the same kind of processor
(Intel/AMD, or ARM such as Apple M-series) and the same Oracle image version.

## Start again with an empty database

**This deletes all data in this project's database.** In `Evaluation_backend`:

```bash
docker compose down -v
docker compose up -d --wait --wait-timeout 600
```

Then run `migrate`, `init_admin` and `seed_demo_data` from step 5 again.

## Use an Oracle you already have

Skip step 4. You need Oracle 23ai or newer.

1. As `SYS`, in your pluggable database, run `CREATE USER SORNTOLA IDENTIFIED BY your_password;`
2. Still as `SYS`, run the `GRANT` lines at the top of `database/oracle_evaluation_schema.sql`.
3. As `SORNTOLA`, run the rest of that file from `PART 2` on. In SQL\*Plus, run `SET SQLBLANKLINES ON` first.
4. Put your host, port, service name and password in `.env`, then continue with step 5.

## Tests

The tests need a running database that has the example data.

| Test | Where | Command |
|---|---|---|
| API, Windows | `Evaluation_backend` | `venv\Scripts\python manage.py test apps` |
| API, Linux / macOS | `Evaluation_backend` | `venv/bin/python manage.py test apps` |
| Website | `evaluation_front` | `npm run test:e2e` |

The API tests undo their changes. The website tests need Google Chrome and leave an example department,
people and review (codes starting with `E2E-`) in the database.

## Problems

| You see | Do this |
|---|---|
| `Cannot connect to the Docker daemon` | Start Docker Desktop and wait until it is running. |
| `mounts denied` or `not shared from the host` | Move the project into your home folder, or add its folder in Docker Desktop → Settings → Resources → File sharing. |
| `Set ORACLE_PASSWORD in Evaluation_backend/.env` | Do step 3, and run the command inside `Evaluation_backend`. |
| The database does not become healthy | Run `docker compose logs oracle`. If the first start failed part-way, [start with an empty database](#start-again-with-an-empty-database). |
| `port is already allocated` (1522) | Write another number in `ORACLE_PORT` in `.env`, then repeat step 4. |
| `ORA-01017` (invalid username or password) | `ORACLE_PASSWORD` is not the password used at the first start. Put the old one back, or start with an empty database. |
| `ORA-12514` (service not known) | Use service name `FREEPDB1`, and wait until the database is healthy. |
| `DPY-6005` (cannot connect) | The database is stopped, or `ORACLE_PORT` is wrong. Do step 4. |
| `ensurepip is not available` | `sudo apt install python3-venv`, delete the `venv` folder and repeat step 5. |
| `python` opens the Microsoft Store or is not found | Reinstall Python with **Add python.exe to PATH**, then open a new terminal. |
| `npm` is blocked: "running scripts is disabled" | In PowerShell, type `npm.cmd` instead of `npm`. |
| Sign-in fails although the password is right | Check that terminal 1 is still running. After 5 wrong passwords the account is locked for 15 minutes. |
| Port 3000 or 8000 is in use | Close the other program. The website expects the API on port 8000. |

## Settings

`Evaluation_backend/.env`:

| Name | Meaning |
|---|---|
| `ORACLE_HOST`, `ORACLE_PORT`, `ORACLE_SERVICE` | Where the database is |
| `ORACLE_USER`, `ORACLE_PASSWORD` | The project's database user |
| `ORACLE_SYS_PASSWORD` | The Oracle administrator, used only by Docker |
| `DJANGO_SECRET_KEY` | Signs the sign-in tokens. Keep it secret |
| `DJANGO_DEBUG` | `True` on your own computer, `False` on a server |
| `DJANGO_ALLOWED_HOSTS` | Names the API answers to, separated by commas |

The website reads one optional variable, `BACKEND_INTERNAL_URL`. The default is `http://localhost:8000/api/v1`.

This guide is for a development computer. `runserver` and `npm run dev` are not meant for a public server.

## Folders

```
Evaluation_backend/   The API. One folder per topic in apps/, docker-compose.yml, .env
evaluation_front/     The website. Pages in src/app, shared parts in src/components
database/             The Oracle tables and PKG_EVALUATION, loaded at the first start
docs/DECISIONS.md     Why things are built the way they are
```

API documentation, while the API runs: http://localhost:8000/api/docs/
