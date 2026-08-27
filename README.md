# Yuanta Analyst Work Board

ระบบเว็บภายในสำหรับทีม Research ใช้จัดการงานหลัก 2 ส่วน

1. **สรุปการออกบทวิเคราะห์** (Research Publication Tracker) — บันทึกบทวิเคราะห์ที่ทีมออก พร้อม Dashboard สรุป Productivity
2. **ตารางการประชุมนักวิเคราะห์** (Analyst Meeting Schedule) — จัดตารางประชุมกับบริษัทจดทะเบียน

รองรับ 2 ภาษา (ไทย / English) ข้อมูลเก็บใน Central Database เดียว ผู้ใช้ทุกคนเห็นข้อมูลชุดเดียวกันและ Sync แบบ Real-time

---

## 1. Technology Stack และเหตุผล

| ส่วน | เทคโนโลยี | เหตุผล |
|---|---|---|
| Frontend + Backend | **Next.js 15 (App Router) + React 19 + TypeScript** | โค้ดเบสเดียวจบทั้ง UI และ API ทำให้ Maintain ง่าย, Type ปลอดภัยตั้งแต่ฐานข้อมูลถึงหน้าจอ, Deploy ได้ทั้ง Vercel / Docker / Node server ธรรมดา |
| UI | **Tailwind CSS v4** | สร้าง UI องค์กรโทนน้ำเงินที่สม่ำเสมอและ Responsive ได้เร็ว ไม่ต้องดูแล CSS แยกไฟล์ |
| Database | **PostgreSQL** ผ่าน `pg` + SQL migration | เป็น Central Database มาตรฐาน มี Constraint/Transaction ครบ, migration เป็นไฟล์ SQL ตรงไปตรงมา อ่านและ Review ได้ ไม่ผูกกับ ORM ตัวใดตัวหนึ่ง |
| Real-time | **PostgreSQL LISTEN/NOTIFY → Server-Sent Events** | ไม่ต้องติดตั้ง Service เพิ่ม (ไม่ต้องมี Redis / WebSocket server) สัญญาณมาจากฐานข้อมูลโดยตรง ทุกการเปลี่ยนแปลงจึงกระจายถึงทุกเบราว์เซอร์เสมอ |
| Concurrency | **Optimistic locking** ด้วยคอลัมน์ `updated_at` | ถ้าผู้ใช้ 2 คนแก้ Record เดียวกัน คนที่บันทึกทีหลังจะได้ HTTP 409 พร้อมข้อความแจ้งเตือน แทนที่จะเขียนทับกันเงียบ ๆ |
| Excel Export | **ExcelJS** (ทำงานฝั่ง Server) | สร้าง `.xlsx` จริงจากข้อมูลในฐานข้อมูล จัดรูปแบบหัวตาราง/ความกว้างคอลัมน์/Freeze pane ได้ |
| Chart | **SVG เขียนเอง** (`src/components/MonthlyChart.tsx`) | กราฟที่ต้องใช้มีแบบเดียว การเขียน SVG ตรง ๆ ทำให้ Bundle เล็ก, ควบคุม Responsive และ Tooltip ได้เต็มที่ และไม่มีความเสี่ยงเรื่อง Dependency ล้าสมัย |

**Deployment approach** — Build เป็น Node server เดียว (`npm run build && npm start`) ต่อกับ PostgreSQL ที่ใดก็ได้ (บน VM ของบริษัท, Docker, Supabase, Neon, RDS) ข้อมูลลับทั้งหมดอยู่ใน Environment Variables ฝั่ง Server เท่านั้น

---

## 2. โครงสร้างโปรเจกต์

```
db/migrations/        SQL migration (schema, trigger, index)
scripts/              migrate / seed / reset / smoke test
src/app/              หน้าเว็บ (App Router)
  page.tsx              หน้าแรก + เมนูหลัก
  research/             สรุปการออกบทวิเคราะห์
  research/dashboard/   Dashboard ผลงานนักวิเคราะห์
  meetings/             ตารางการประชุม
  analysts/             จัดการรายชื่อนักวิเคราะห์
  api/                  REST API (analysts, publications, meetings, export, stream)
src/components/       UI components ที่ใช้ร่วมกัน
src/i18n/             พจนานุกรม ไทย/อังกฤษ + Language provider
src/lib/              db, repository (SQL ทั้งหมด), validation, realtime, auth seam
tests/                Unit test (node --test)
```

**หลักการแบ่งชั้น** — SQL อยู่ใน `src/lib/repository.ts` ที่เดียว, API route ทำหน้าที่ Validate + แปลง HTTP, หน้าเว็บเรียก API ผ่าน `src/lib/client.ts` เพิ่มฟีเจอร์ใหม่จึงเป็นการเพิ่มไฟล์ในรูปแบบเดิม ไม่ต้องแก้โครงสร้าง

---

## 3. Database Schema

```
analysts                        research_publications
──────────────────              ─────────────────────────
id           uuid PK            id                uuid PK
name         text (unique,      publication_date  date
             case-insensitive)  stock_symbol      text
active       boolean            research_type     enum(company_update, analyst_note,
created_at   timestamptz                               earnings_results, other)
updated_at   timestamptz        other_type        text (บังคับเมื่อ type = other)
                                created_at        timestamptz
                                updated_at        timestamptz

        research_publication_analysts  (junction, many-to-many)
        ────────────────────────────────
        publication_id  uuid FK → research_publications (ON DELETE CASCADE)
        analyst_id      uuid FK → analysts              (ON DELETE RESTRICT)
        position        integer   ลำดับผู้เขียน
        PRIMARY KEY (publication_id, analyst_id)   ← กันชื่อซ้ำในฉบับเดียวกัน

meetings
─────────────────────────
id              uuid PK
analyst_id      uuid FK → analysts (ON DELETE RESTRICT)
company_symbol  text
meeting_date    date
meeting_time    time   (CHECK 07:00–20:00)
meeting_type    enum(analyst_meeting, company_visit, company_update, plant_visit)
created_at      timestamptz
updated_at      timestamptz
```

**จุดออกแบบที่สำคัญ**

- ใช้ **Analyst ID (uuid)** เป็น Primary Key ทุกที่ เปลี่ยนชื่อนักวิเคราะห์แล้วข้อมูลย้อนหลังยังเชื่อมถูกต้อง
- `ON DELETE RESTRICT` ทำให้ **ลบนักวิเคราะห์ที่มีประวัติไม่ได้** ระบบจะแนะนำให้ตั้งเป็น *Inactive* แทน — Inactive จะไม่ขึ้นใน Dropdown ของรายการใหม่ แต่ข้อมูลเก่าและรายงานยังครบ
- **ไม่มี** Unique index บน (date, time) ของ Meeting เพราะเวลาเดียวกันมีหลายประชุมได้ ระบบเพียง *เตือน* เมื่อนักวิเคราะห์คนเดียวกันชนเวลากัน
- Trigger `notify_board_change` ยิง `pg_notify` ทุกครั้งที่มีการเขียน คือกลไก Real-time ของระบบ
- Trigger `set_updated_at` ดูแล `updated_at` ซึ่งใช้เป็น Row version สำหรับ Optimistic locking

---

## 4. Installation

ต้องมี **Node.js 20+** และ **PostgreSQL 14+**

```bash
git clone <repo-url>
cd Yuanta-Analyst-Work-Board
npm install
```

### 4.1 Setup database

สร้างฐานข้อมูลและผู้ใช้

```bash
createdb yuanta_board
psql -c "CREATE ROLE yuanta LOGIN PASSWORD 'เปลี่ยนรหัสผ่านนี้';"
psql -c "GRANT ALL ON DATABASE yuanta_board TO yuanta;"
```

### 4.2 Configure environment variables

```bash
cp .env.example .env.local
```

แก้ `.env.local`

| ตัวแปร | ความหมาย |
|---|---|
| `DATABASE_URL` | Connection string ของ PostgreSQL (**จำเป็น**) |
| `DATABASE_SSL` | ใส่ `require` เมื่อผู้ให้บริการฐานข้อมูลบังคับ TLS (Supabase / Neon / RDS) นอกนั้นใส่ `disable` |
| `PORT` | พอร์ตของ `npm start` (ค่าเริ่มต้น 3000) |

> `.env.local` อยู่ใน `.gitignore` อยู่แล้ว **ห้าม** commit รหัสผ่านฐานข้อมูลหรือ Secret ใด ๆ เข้า repository

### 4.3 Migrate และใส่ข้อมูลตัวอย่าง

```bash
npm run db:migrate   # สร้างตาราง / trigger / index
npm run db:seed      # ข้อมูลตัวอย่าง (ข้ามอัตโนมัติถ้ามีข้อมูลอยู่แล้ว)
```

---

## 5. Development

```bash
npm run dev          # http://localhost:3000
npm run typecheck    # ตรวจ TypeScript
npm test             # Unit test (วันที่ / Validation / Business rule)
npm run db:reset     # ล้างฐานข้อมูลแล้ว migrate + seed ใหม่ (ใช้เฉพาะตอนพัฒนา)
```

ทดสอบ API แบบ End-to-end กับเซิร์ฟเวอร์ที่รันอยู่

```bash
BASE_URL=http://127.0.0.1:3000 node scripts/smoke.mjs
```

สคริปต์นี้จะสร้าง แก้ไข และลบข้อมูลทดสอบของตัวเองจนครบทุกเส้นทาง แล้วเก็บกวาดให้เรียบร้อย

---

## 6. Production build และ Deploy

```bash
npm run build
npm start            # ใช้ PORT จาก environment
```

### 6.1 Deploy บน Render + Neon (แนะนำ)

Render รัน Node เป็น process ที่อยู่ตลอด ทำให้ Real-time (LISTEN/NOTIFY + SSE)
ทำงานได้เต็มที่ตามที่ออกแบบไว้ ต่างจาก Serverless ที่ตัดการเชื่อมต่อเป็นระยะ

**ขั้นที่ 1 — สร้างฐานข้อมูลบน Neon**

1. สมัคร/เข้า https://console.neon.tech
2. **Create project** ตั้งชื่อเช่น `yuanta-board` เลือก Region ใกล้ผู้ใช้ที่สุด
   (`Asia Pacific (Singapore)` เหมาะกับทีมในไทย)
3. หลังสร้างเสร็จ Neon จะแสดง Connection string ให้ **เลือกแบบ Direct connection**
   (ปิดสวิตช์ *Connection pooling*) — สังเกตว่า host **ต้องไม่มีคำว่า `-pooler`**

   ```
   ✅ ถูก   postgresql://user:pass@ep-xxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ❌ ผิด   postgresql://user:pass@ep-xxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ```

   > **สำคัญ** — Connection pooler ของ Neon ทำงานแบบ transaction mode ซึ่ง
   > **ไม่ส่ง `LISTEN/NOTIFY`** ถ้าใช้ตัว pooled ระบบจะยังใช้งานได้ปกติทุกอย่าง
   > แต่ Real-time จะเงียบไปโดยไม่มี Error ให้เห็น (แอปจะเตือนใน Log ให้
   > และถอยไปใช้ Polling ทุก 20 วินาทีแทน)

4. เก็บ Connection string ไว้ใช้ขั้นถัดไป

**ขั้นที่ 2 — Deploy บน Render**

1. เข้า https://dashboard.render.com → **New** → **Blueprint**
2. เลือก Repository นี้ Render จะอ่าน `render.yaml` และตั้งค่าให้อัตโนมัติ
3. ที่ช่อง Environment Variable `DATABASE_URL` ให้วาง Connection string จาก Neon
   (ตัว Direct) — ค่านี้ไม่ได้เก็บไว้ในโค้ด จึงต้องกรอกตอน Deploy
4. กด **Apply** แล้วรอ Build

`render.yaml` ตั้ง `preDeployCommand: npm run db:migrate` ไว้แล้ว ทุกครั้งที่ Deploy
ระบบจะสร้าง/อัปเดตตารางให้เอง (migration ที่รันไปแล้วจะถูกข้าม จึงรันซ้ำได้ปลอดภัย)

**ขั้นที่ 3 — ใส่ข้อมูลตัวอย่าง (ถ้าต้องการ)**

เปิด **Shell** ของ Service บน Render แล้วรัน

```bash
npm run db:seed
```

**ข้อควรทราบเรื่องแพ็กเกจ**

- `render.yaml` ตั้งไว้ที่ plan `starter` (มีค่าใช้จ่าย) เพราะ plan `free` ของ Render
  จะ **หยุด Service เมื่อไม่มีคนใช้ 15 นาที** ทำให้เปิดครั้งถัดไปช้าและ Real-time หลุด
  ถ้าจะลองก่อนให้เปลี่ยนเป็น `plan: free` ได้ แต่ `preDeployCommand` ใช้ไม่ได้บน free
  ต้องรัน `npm run db:migrate` เองผ่าน Shell
- แอปจะเปิด Connection ค้างไว้กับฐานข้อมูล **เฉพาะตอนมีคนเปิดหน้าเว็บอยู่** เมื่อไม่มี
  ใครใช้ระบบจะปิด Connection ให้ Neon เข้าสู่โหมด Auto-suspend ได้ ไม่กิน Compute ฟรี
  โดยเปล่าประโยชน์

### 6.2 Deploy บน VM / Docker ของบริษัท

```bash
npm ci
npm run build
DATABASE_URL=... npm run db:migrate
DATABASE_URL=... PORT=3000 npm start
```

แนะนำให้รันด้วย systemd หรือ pm2 และวาง Nginx เป็น Reverse proxy โดย **ปิด buffering ของ `/api/stream`** เพื่อให้ Real-time ทำงาน

```nginx
location /api/stream {
    proxy_pass http://127.0.0.1:3000;
    proxy_buffering off;
    proxy_read_timeout 3600s;
    proxy_set_header Connection '';
    proxy_http_version 1.1;
}
```

### 6.3 หมายเหตุเรื่อง Serverless (Vercel / Lambda)

ระบบนี้ใช้ Server-Sent Events ที่ต้องเปิดค้างไว้ ซึ่งขัดกับ Serverless function
ที่มี `maxDuration` จำกัดเสมอ ถ้าจำเป็นต้องขึ้น Serverless จริง ๆ ควรเปลี่ยน
`src/lib/useRealtime.ts` ไปใช้ Polling แทน SSE และใช้ Connection pooler สำหรับ
Query ปกติ มิฉะนั้นจะเปลือง Function hours และ Database connection โดยไม่จำเป็น

## 7. Backup / Restore

สำรองข้อมูลทั้งฐาน (แนะนำตั้ง cron รายวัน)

```bash
pg_dump --format=custom --file=yuanta_board_$(date +%F).dump "$DATABASE_URL"
```

กู้คืนลงฐานข้อมูลเปล่า

```bash
createdb yuanta_board_restore
pg_restore --dbname=yuanta_board_restore --clean --if-exists yuanta_board_2026-08-27.dump
```

ส่งออกเฉพาะข้อมูลเป็น SQL อ่านง่าย

```bash
pg_dump --data-only --inserts "$DATABASE_URL" > data.sql
```

ตรวจว่า Backup ใช้ได้จริงด้วยการ Restore ลงฐานข้อมูลชั่วคราวเป็นระยะ

---

## 8. Security

Version แรกยังไม่มีระบบ Login รายบุคคลตาม Requirement แต่วางโครงไว้แล้ว

- **ฐานข้อมูลไม่เปิดให้เบราว์เซอร์เข้าถึงโดยตรง** ทุกคำสั่งวิ่งผ่าน API ฝั่ง Server, `DATABASE_URL` ไม่เคยถูกส่งไปที่ Client (ไม่มีตัวแปรขึ้นต้นด้วย `NEXT_PUBLIC_` ที่เกี่ยวกับฐานข้อมูล)
- ทุก Query ใช้ **Parameterized statement** ป้องกัน SQL injection
- Validation ทำงาน **ทั้งสองฝั่ง** และมี CHECK constraint ในฐานข้อมูลเป็นด่านสุดท้าย
- `src/lib/auth.ts` คือจุดเดียวที่ต้องแก้เมื่อจะเพิ่ม Authentication — ทุก API route เรียกผ่าน `authorize()` อยู่แล้ว ให้เปลี่ยนไปตรวจ Session cookie หรือ SSO header แล้ว `return { ok: false }` เมื่อไม่ผ่าน route จะตอบ 401 ให้เอง
- ควรจำกัดการเข้าถึงเว็บไว้ในเครือข่ายภายในหรือหลัง VPN จนกว่าจะเพิ่มระบบ Login

---

## 9. Feature ที่ทดสอบแล้ว

Unit test 11 รายการ (`npm test`), API test 43 รายการ (`scripts/smoke.mjs`) และการทดสอบผ่านเบราว์เซอร์จริง ครอบคลุม

- เพิ่ม / แก้ไข / ลบ นักวิเคราะห์ และกฎ Active–Inactive (ลบไม่ได้ถ้ามีประวัติ)
- เพิ่ม / แก้ไข / ลบ บทวิเคราะห์ รวมถึงบทวิเคราะห์ที่มีนักวิเคราะห์หลายคน และการกันเลือกชื่อซ้ำ
- การเรียงลำดับ (วันที่ใหม่→เก่า, วันเดียวกันเรียงชื่อหุ้น A→Z) และ Filter ทุกช่อง + Clear Filter
- การคำนวณ Dashboard (Total ไม่ Double count, รายนักวิเคราะห์นับให้ทุกคนที่มีชื่อ) และ Monthly Chart
- เพิ่ม / แก้ไข / ลบ Meeting, การจองเวลาซ้ำได้, และคำเตือน Schedule Conflict ที่ไม่บล็อกการบันทึก
- Shortcut เมื่อวาน / วันนี้ / พรุ่งนี้ และ Custom Date Range
- การสลับภาษา ไทย ↔ English
- Real-time sync ระหว่างสองเบราว์เซอร์
- Excel Export ทั้งแบบทั้งหมดและตาม Filter
- Responsive บน Desktop / Tablet / Mobile
