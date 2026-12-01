# Stress test results (500 concurrent users)

Run: 2026-12-01T18:23:53.180Z · 20 s measured after 5 s warm-up · timeout 10 s · UV_THREADPOOL_SIZE 12

Data: 650 seeded users (one per connection), 40000 check-in pool accounts.

Machine: 13th Gen Intel(R) Core(TM) i5-13420H (12 logical cores), 15.6 GB RAM, win32 10.0.26300, Node v24.21.0, MySQL 8.0.46. load generator, API server and MySQL (Docker, tmpfs) on the same machine.

| Scenario | Users | Req/s | p50 ms | p95 ms | p99 ms | Max ms | Errors | Availability | Status codes | Target (main pages ≤ 4 s, 99%) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---|
| login | 500 | 144.6 | 3053 | 5809.5 | 7211.5 | 7262.6 | 0.00% | 100.00% | 200×2892 | NOT met (p95 > 4 s) |
| auth-me | 500 | 1529.6 | 312.7 | 456.4 | 509.6 | 667.7 | 0.00% | 100.00% | 200×30592 | p95 ≤ 2 s (not a page load) |
| checkin-checkout | 500 | 309.5 | 1206.1 | 2815.9 | 3102 | 3150 | 0.00% | 100.00% | 201×6189 | p95 ≤ 4 s (not a page load) |
| requests-list | 500 | 216.1 | 1897.4 | 4187.4 | 4842 | 5217.9 | 0.00% | 100.00% | 200×4321 | NOT met (p95 > 4 s) |
| notifications | 500 | 390.1 | 1205.5 | 1691.3 | 2299.1 | 2359.3 | 0.00% | 100.00% | 200×7801 | met (p95 ≤ 2 s) |
| dashboard | 500 | 167.5 | 2862.3 | 3932.8 | 4128.8 | 4229.5 | 0.00% | 100.00% | 200×3350 | met (p95 ≤ 4 s) |
| mixed | 500 | 318.3 | 1451.2 | 2702.5 | 3185.5 | 4097.3 | 0.00% | 100.00% | 200×5906 201×460 | met (p95 ≤ 4 s) |

Server alive after the run: yes: the process is running and POST /auth/login answered 200 in 526 ms

Scenarios:

- **login**: POST /auth/login (bcrypt cost 10), rotating over the 200 seeded users
- **auth-me**: GET /auth/me, every role
- **checkin-checkout**: POST /attendance/check-in then check-out, a fresh pool account per cycle
- **requests-list**: GET /requests?limit=20, every role (scope by role)
- **notifications**: GET /notifications?limit=20, every role
- **dashboard**: GET /reports/dashboard as managers and HR
- **mixed**: Realistic mix (fixed weighted sequence of 100 requests per connection): notifications 20%, requests 15%, /auth/me 10%, org chart 10%, leave balance 10%, payroll 10%, attendance or team list 8%, tasks 7%, new leave request 5%, dashboard (employees: leave balance) 5%
