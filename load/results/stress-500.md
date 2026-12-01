# Stress test results (500 concurrent users)

Run: 2026-12-01T18:13:48.613Z · 20 s measured after 5 s warm-up · timeout 10 s · UV_THREADPOOL_SIZE default (4)

Data: 650 seeded users (one per connection), 40000 check-in pool accounts.

Machine: 13th Gen Intel(R) Core(TM) i5-13420H (12 logical cores), 15.6 GB RAM, win32 10.0.26300, Node v24.21.0, MySQL 8.0.46. load generator, API server and MySQL (Docker, tmpfs) on the same machine.

| Scenario | Users | Req/s | p50 ms | p95 ms | p99 ms | Max ms | Errors | Availability | Status codes | Target (main pages ≤ 4 s, 99%) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---|
| login | 500 | 32.7 | 7821.7 | 9792.2 | 9979.1 | 10000.9 | 34.70% | 65.30% | 200×653 timeouts×347 | NOT met (p95 > 4 s, availability below 99%) |
| auth-me | 500 | 1103 | 439.8 | 605.4 | 691.4 | 873.7 | 0.00% | 100.00% | 200×22060 | p95 ≤ 2 s (not a page load) |
| checkin-checkout | 500 | 275 | 1768.1 | 2074.9 | 2128.6 | 2156.6 | 0.00% | 100.00% | 201×5500 | p95 ≤ 4 s (not a page load) |
| requests-list | 500 | 435.5 | 1102 | 1805.6 | 2396.6 | 2529.1 | 0.00% | 100.00% | 200×8709 | met (p95 ≤ 2 s) |
| notifications | 500 | 771.9 | 616.9 | 1048.4 | 1248.4 | 1467.4 | 0.00% | 100.00% | 200×15438 | met (p95 ≤ 2 s) |
| dashboard | 500 | 265.4 | 1817.5 | 2623.7 | 3060.8 | 3214.1 | 0.00% | 100.00% | 200×5308 | met (p95 ≤ 4 s) |
| mixed | 500 | 498.1 | 814.7 | 2211 | 2552.9 | 5027.4 | 0.00% | 100.00% | 200×9461 201×500 | met (p95 ≤ 4 s) |

Server alive after the run: yes: the process is running and POST /auth/login answered 200 in 402 ms

Scenarios:

- **login**: POST /auth/login (bcrypt cost 10), rotating over the 200 seeded users
- **auth-me**: GET /auth/me, every role
- **checkin-checkout**: POST /attendance/check-in then check-out, a fresh pool account per cycle
- **requests-list**: GET /requests?limit=20, every role (scope by role)
- **notifications**: GET /notifications?limit=20, every role
- **dashboard**: GET /reports/dashboard as managers and HR
- **mixed**: Realistic mix (fixed weighted sequence of 100 requests per connection): notifications 20%, requests 15%, /auth/me 10%, org chart 10%, leave balance 10%, payroll 10%, attendance or team list 8%, tasks 7%, new leave request 5%, dashboard (employees: leave balance) 5%
