# Database Schema Design — Event Ticket Booking System

**Date:** 2026-12-12  
**Status:** Approved for planning  
**Scope:** PostgreSQL + Prisma ORM schema (`backend/prisma/schema.prisma`), initial migration with SQL `CHECK` constraints, and database integrity verification.

---
           
## 1. Goals & Constraints

- Model `User`, `Event`, and `Booking` in PostgreSQL using Prisma ORM (`prisma-client-js` + `@prisma/adapter-pg` configured in `backend/prisma.config.ts` and `backend/src/config/db.ts`).
- Enforce all domain integrity rules from `AGENTS.md` at both the database layer and the repository/service layer:
  - Preserve financial and booking history by blocking event deletion when bookings exist (`409 Conflict`).
  - Store exact decimal currency values (`DECIMAL(10, 2)`) for `ticketPrice` and `totalPrice`.
  - Use UUID primary keys (`@db.Uuid`) to avoid sequential ID enumeration.
  - Keep `Event.category` as a `String` so new categories do not require database migrations.
  - Guarantee atomic seat deductions and cancellations under concurrent requests.

---

## 2. Prisma Configuration & Schema

Since `backend/prisma.config.ts` already supplies `datasource.url` from `DATABASE_URL`, `backend/prisma/schema.prisma` omits `url` in `datasource db`:

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
}

enum Role {
  USER  @map("user")
  ADMIN @map("admin")
}

enum BookingStatus {
  CONFIRMED @map("confirmed")
  CANCELLED @map("cancelled")
}

model User {
  id           String    @id @default(uuid()) @db.Uuid
  name         String
  email        String    @unique
  passwordHash String    @map("password_hash")
  role         Role      @default(USER)
  createdAt    DateTime  @default(now()) @map("created_at")
  updatedAt    DateTime  @updatedAt @map("updated_at")
  bookings     Booking[]

  @@map("users")
}

model Event {
  id             String    @id @default(uuid()) @db.Uuid
  eventCode      String    @unique @map("event_code")
  name           String
  venue          String
  category       String
  dateTime       DateTime  @map("date_time")
  ticketPrice    Decimal   @map("ticket_price") @db.Decimal(10, 2)
  seatsAvailable Int       @map("seats_available")
  createdAt      DateTime  @default(now()) @map("created_at")
  updatedAt      DateTime  @updatedAt @map("updated_at")
  bookings       Booking[]

  @@index([category, dateTime])
  @@index([ticketPrice])
  @@map("events")
}

model Booking {
  id         String        @id @default(uuid()) @db.Uuid
  userId     String        @map("user_id") @db.Uuid
  eventId    String        @map("event_id") @db.Uuid
  tickets    Int
  totalPrice Decimal       @map("total_price") @db.Decimal(10, 2)
  status     BookingStatus @default(CONFIRMED)
  bookedAt   DateTime      @default(now()) @map("booked_at")
  updatedAt  DateTime      @updatedAt @map("updated_at")

  user  User  @relation(fields: [userId], references: [id], onDelete: Restrict)
  event Event @relation(fields: [eventId], references: [id], onDelete: Restrict)

  @@index([userId, bookedAt])
  @@index([eventId])
  @@map("bookings")
}
```

### API Serialization Notes
- `Role` and `BookingStatus` map to lowercase strings (`"user"` / `"admin"`, `"confirmed"` / `"cancelled"`) in PostgreSQL and are serialized as lowercase strings at the API boundary to match `AGENTS.md`.
- `Decimal` fields (`ticketPrice`, `totalPrice`) are computed with `Prisma.Decimal` arithmetic (`event.ticketPrice.mul(tickets)`) and formatted consistently at the API boundary without floating-point rounding.

---

## 3. Relations, Indexes & SQL Check Constraints

### Referential Integrity
- `Booking -> User`: `onDelete: Restrict`
- `Booking -> Event`: `onDelete: Restrict`
- Attempting `DELETE /api/events/:id` when bookings exist raises a foreign key constraint error (Prisma `P2003`), which the service/error handler maps to `409 Conflict`.

### Indexes
- `users.email` (unique): fast authentication lookup and duplicate registration rejection (`409`).
- `events.event_code` (unique): duplicate `eventCode` rejection on create/update (`409`).
- `events(category, date_time)` and `events(ticket_price)`: supports `GET /api/events/search` filters across category, date range, and price range.
- `bookings(user_id, booked_at)`: supports `GET /api/bookings/me` ordered by booking time.
- `bookings(event_id)`: fast foreign key checks and event booking lookups.

### PostgreSQL `CHECK` Constraints
Added to the initial Prisma migration SQL before applying:
```sql
ALTER TABLE "events"
  ADD CONSTRAINT "events_seats_available_non_negative" CHECK ("seats_available" >= 0),
  ADD CONSTRAINT "events_ticket_price_non_negative" CHECK ("ticket_price" >= 0);

ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_tickets_positive" CHECK ("tickets" >= 1),
  ADD CONSTRAINT "bookings_total_price_non_negative" CHECK ("total_price" >= 0);
```

---

## 4. Transactional Data Flow & Concurrency Safety

- **Book Tickets (`POST /api/events/:id/book`):**
  Runs inside `prisma.$transaction`:
  1. Fetch `Event` by `id`; reject with `404` if missing or `400` if `event.dateTime <= now`.
  2. Execute conditional atomic decrement: `event.updateMany({ where: { id, seatsAvailable: { gte: tickets } }, data: { seatsAvailable: { decrement: tickets } } })`.
  3. If `count === 0`, reject (`400`/`409`) without modifying `seatsAvailable`.
  4. Insert `Booking` with `totalPrice = event.ticketPrice.mul(tickets)` and `status = CONFIRMED`.

- **Cancel Booking (`POST /api/bookings/:id/cancel`):**
  Runs inside `prisma.$transaction`:
  1. Fetch `Booking` with `Event`; reject with `404` if missing, `403` if `booking.userId !== currentUserId`, or `400` if `booking.event.dateTime <= now`.
  2. Execute conditional atomic status transition: `booking.updateMany({ where: { id, status: 'CONFIRMED' }, data: { status: 'CANCELLED' } })`.
  3. If `count === 0`, reject with `409` (cannot cancel twice).
  4. Atomically increment `Event.seatsAvailable` by `booking.tickets`.

- **Add Seats (`POST /api/events/:id/add-seats`):**
  Validates integer `seats >= 1` and atomically increments `Event.seatsAvailable`.

---

## 5. Verification Plan

All schema tests run against the persistent PostgreSQL instance defined in `backend/docker-compose.yml` (no SQLite `:memory:` or mock arrays):
1. `prisma validate` and `prisma migrate dev` succeed cleanly, and `prisma generate` resolves `PrismaClient` in `backend/src/config/db.ts` (`tsc --noEmit` exits `0`).
2. Integration tests verify:
   - Unique constraints on `users.email` and `events.event_code`
   - `onDelete: Restrict` prevents deleting an `Event` that has `Booking` rows
   - SQL `CHECK` constraints reject `seats_available < 0`, `ticket_price < 0`, `tickets < 1`, and `total_price < 0`
   - Concurrent booking transactions never oversell `seats_available`.
