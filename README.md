# Distributed Job Queue & Worker System (Prototype)

This project is a small-scale prototype of a distributed job queue.  
It demonstrates the full lifecycle of background jobs — submission, queuing, processing, retries, DLQ handling, and monitoring through a dashboard.

The focus is correctness, durability, and observability rather than production-level scale.

---

## 1. Architecture Overview

The system consists of four components:

### **1. API Server (NestJS)**
- Accepts job submissions
- Enforces idempotency, rate limiting, and concurrency limits
- Exposes job status APIs and DLQ routes
- Persists job metadata in Postgres

### **2. Worker (BullMQ)**
- Pulls jobs from Redis queue
- Uses lease → process → ack model
- Retries failed jobs (exponential backoff)
- Moves max-retry jobs to DLQ

### **3. Storage**
- **Postgres** for job metadata  
- **Redis** for the job queue + rate limiting counters

### **4. Dashboard (React + Vite)**
- Polls backend every 3s (keeps UI simpler than WebSockets)
- Displays job statuses and DLQ items
- Allows retrying or deleting DLQ tasks

---

## 2. Features Implemented

### ✔ Job API
- Submit job (`POST /jobs`)
- Query jobs (`GET /jobs?tenantId=&status=`)
- Get job details (`GET /jobs/:id`)
- Dead Letter Queue:
  - `/jobs/dlq`
  - `/jobs/dlq/:id`
  - `/jobs/dlq/:id/retry`
  - `/jobs/dlq/:id` (DELETE)

### ✔ Persistence
- Job metadata survives restarts  
- Attempts, timestamps, and lastError tracked  

### ✔ Worker Logic
- Lease = mark RUNNING when processing begins  
- Ack = mark COMPLETED on success  
- Retry = BullMQ attempts with exponential backoff  
- Failures after max retries → DLQ  

### ✔ Rate Limits & Quotas
- Per-tenant concurrency: **max 5 running/pending jobs**
- Rate limit: **10 jobs/min per tenant** (Redis `INCR` + TTL)

### ✔ Dashboard (React)
- Job list + DLQ list
- Status summary cards (Pending / Running / Completed)
- Retry + Delete DLQ items
- Polling (3s) for simplicity

### ✔ Observability
- Logs for submit/start/finish/failure
- Stores timestamps + attempt counts
- Easy to add metrics endpoint if extended

---

## 3. How to Run

### **Prerequisite**
Install dependencies:
- Node.js
- Docker (for Postgres + Redis)

---

### **Step 1: Start Services (Postgres + Redis)**

```bash
docker compose up -d

## 4. Design Trade-Offs
1. Polling instead of WebSockets

The dashboard uses polling every 3 seconds.
For a prototype, polling avoids the overhead of managing WebSocket connections, subscriptions, and reconnection logic. Since jobs run for multiple seconds, the slight delay is acceptable.

2. BullMQ instead of building a custom queue

BullMQ already provides retries, backoff, scheduling, and failure events.
Re-implementing all of these for an assignment would add complexity without improving clarity.

3. Postgres for job metadata

Using Postgres ensures job history is durable and queryable.
This makes debugging and dashboard rendering straightforward and reliable.

4. Redis-based rate limiting

Using INCR + TTL is simple and avoids race conditions.
It’s accurate enough for per-tenant quotas and easy to inspect.

5. No autoscaling

Workers run as a single process.