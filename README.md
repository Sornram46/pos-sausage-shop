# เตาถ่าน POS

เว็บแอป Next.js สำหรับขายไส้กรอกหน้าร้าน จัดการวัตถุดิบ และสรุปรายรับ–รายจ่าย รองรับมือถือ แท็บเล็ต และคอมพิวเตอร์

## เปิดโหมดทดลอง

ใช้ Node.js 20.19 ขึ้นไป

```bash
npm ci
npm run dev
```

เปิด [เว็บแอปในเครื่อง](http://localhost:3000) เมื่อเว้นค่า Neon ทั้งสามค่า ระบบจะเริ่มด้วยสต็อกตัวอย่างและเก็บรายการที่บันทึกไว้ในเบราว์เซอร์เครื่องนั้น

## เชื่อม Neon สำหรับร้านจริง

1. เปิด SQL Editor ของโปรเจกต์ Neon เลือก branch และฐานข้อมูลของร้าน แล้วรัน [migration สร้างตาราง POS](db/migrations/001_pos.sql), [migration ชื่อผู้ใช้](db/migrations/002_login_usernames.sql), [migration หน่วยนับสต็อก](db/migrations/003_stock_units.sql) และ [migration ลบรายการสต็อก](db/migrations/004_archive_stock.sql) ตามลำดับ หากตั้งฐานข้อมูล POS ไว้แล้ว ให้รันเฉพาะ migration ที่ยังไม่ได้ใช้
2. ใน branch เดียวกัน เปิด **Managed Better Auth** ใน Neon Console ตั้งค่าให้เข้าสู่ระบบด้วยอีเมลและรหัสผ่าน แล้วคัดลอก Auth URL หากทดสอบผ่าน `localhost` ให้เปิดการอนุญาต localhost ในการตั้งค่า Auth ของ branch ด้วย [คู่มือ Neon Auth สำหรับ Next.js](https://neon.com/docs/auth/quick-start/nextjs-api-only)
3. คัดลอก `.env.example` เป็น `.env.local` แล้วตั้งค่าตามรายการด้านล่าง จากนั้นเปิด Next.js ใหม่
4. ที่หน้าเข้าสู่ระบบของ POS กด **สมัครสมาชิก** แล้วกรอกชื่อผู้ใช้ อีเมล และรหัสผ่าน ถ้าเปิดการยืนยันอีเมลใน Neon ให้กรอกรหัสที่ได้รับหรือเปิดลิงก์ในอีเมล เมื่อสมัครเสร็จให้เข้าสู่ระบบด้วยชื่อผู้ใช้กับรหัสผ่าน บัญชีเดิมที่ชื่อซ้ำสามารถกรอกอีเมลในช่องชื่อผู้ใช้ได้ [คู่มือการยืนยันอีเมลของ Neon](https://neon.com/docs/auth/guides/email-verification)
5. ระบบสร้างข้อมูลร้านแยกตามบัญชีและเริ่มสต็อกที่ศูนย์ ให้บันทึกยอดตั้งต้นที่หน้า **จัดการสต็อก**

| ตัวแปร | ค่าที่ใช้ |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string จาก **Connect** ใช้ฐานข้อมูลและ role เดียวกับที่รัน migration |
| `NEON_AUTH_BASE_URL` | Auth URL จาก **Managed Better Auth** ของ branch เดียวกัน |
| `NEON_AUTH_COOKIE_SECRET` | ค่าสุ่มสำหรับเซ็นคุกกี้ อย่างน้อย 32 ตัวอักษร สร้างด้วย `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"` |

Next.js เชื่อมฐานข้อมูลจากฝั่งเซิร์ฟเวอร์ผ่าน Neon Serverless Driver และอ่านบัญชีจากเซสชัน Neon Auth ข้อมูลทดลองเก็บในเบราว์เซอร์แยกจากข้อมูลร้านจริง [คู่มือ Neon Serverless Driver](https://neon.com/docs/serverless/serverless-driver)

## วิธีใช้งาน

- **ขายหน้าร้าน** มีชุดเริ่มต้น 20, 30, 40, 50 และ 100 บาท ที่ราคาลูกละ 2 บาท ชุดกำหนดเองกรอกได้ทั้งราคาและจำนวนลูก ยอดที่กรอกเป็นราคาต้องหารด้วยราคาต่อลูกลงตัว ค่าเริ่มต้นไม่มีขั้นต่ำสำหรับชุดกำหนดเอง
- **ประวัติออเดอร์** ใช้ตรวจยอด เงินรับ เงินทอน และช่องทางชำระ สำหรับเงินโอนให้ตรวจยอดเข้าบัญชีก่อนยืนยัน การยกเลิกคืนสต็อกและปรับยอดขายในวันที่บันทึกออเดอร์ การคืนเงินให้ลูกค้าทำผ่านช่องทางเดิมของร้าน
- **สต็อก** เริ่มต้นด้วยไส้กรอก ผักกาด พริก ขิง ถุง ไม้จิ้ม และถ่านหิน พิมพ์หน่วยนับเองได้ทั้งตอนเพิ่มและแก้ไขวัตถุดิบ ประวัติการเคลื่อนไหวจะแสดงหน่วยที่ใช้ในตอนบันทึก เพิ่มรายการรับเข้าและเบิกออก ตั้งจุดเตือนและอัตราตัดได้รายวัตถุดิบ ค่าเริ่มต้นตัดไส้กรอกตามจำนวนลูก พร้อมถุงและไม้จิ้มอย่างละหนึ่งต่อชุด กดไอคอนถังขยะเพื่อลบรายการจากตารางและหยุดตัดสต็อกเมื่อขาย โดยยังเปิดดูประวัติเดิมได้
- **รายรับ–รายจ่าย** ดึงยอดขายจากออเดอร์ที่ชำระแล้ว และให้เสริมรายรับอื่นหรือรายจ่ายย้อนหลังได้ตามวันที่ของกรุงเทพฯ
- **ตั้งค่าร้าน** เปลี่ยนชื่อร้าน ชื่อสินค้า ราคาต่อลูก ยอดสั่งขั้นต่ำ ชุดพร้อมขาย และเปิดหรือปิดช่องทางชำระเงิน

## ภาพหน้าขาย

ไฟล์ [sausage-hero.webp](public/sausage-hero.webp) สร้างด้วย ImageGen และบันทึกเป็น WebP สำหรับเว็บ

<details>
<summary>พรอมป์ภาพ</summary>

> Realistic food photography for a Thai grilled sausage point-of-sale web app. Single very wide horizontal photo with subject on the right half and left half an almost solid dark charcoal/navy (#20232e) negative space for overlaying website text. Right side close-up of deeply golden blistered round Thai Isan pork-and-rice sausages clustered on thin bamboo skewers, small round golfball-shaped juicy links, edible shine, slight grill char. A dark cast-iron wire grill over subtle orange charcoal embers, garnished sparsely at far right with one red and one green Thai chili pepper and a pale cabbage leaf. Deep dramatic lighting, orange grill warmth against rich charcoal slate, faint grill smoke, macro food editorial, vibrant but authentic, appealing detail. Camera close and low-three-quarter overhead looking down slightly, quiet even dark left 43%, food takes up full height on right. Horizontal panorama around 3:1, no text, no logos, no people, no graphics.

</details>
