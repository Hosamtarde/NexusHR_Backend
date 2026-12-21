# Stress test results (500 concurrent users)

Run: 2026-12-18T19:54:37.309Z · 20 s measured after 5 s warm-up · timeout 10 s · UV_THREADPOOL_SIZE 12

Data: 650 seeded users (one per connection), 40000 check-in pool accounts.

Machine: 13th Gen Intel(R) Core(TM) i5-13420H (12 logical cores), 15.6 GB RAM, win32 10.0.26300, Node v24.21.0, MySQL 8.0.46. load generator, API server and MySQL (Docker, tmpfs) on the same machine.

| Scenario | Users | Req/s | p50 ms | p95 ms | p99 ms | Max ms | Errors | Availability | Status codes | Target (main pages ≤ 4 s, 99%) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---|
| login | 500 | 155 | 2903.9 | 4556.1 | 4694.3 | 4839 | 0.00% | 100.00% | 200×3099 | NOT met (p95 > 4 s) |
| auth-me | 500 | 1266.5 | 354.4 | 558.8 | 608.4 | 673.4 | 0.00% | 100.00% | 200×25329 | p95 ≤ 2 s (not a page load) |
| checkin-checkout | 500 | 350 | 1300.9 | 1892.9 | 1937.4 | 2050.6 | 0.00% | 100.00% | 201×7000 | p95 ≤ 2 s (not a page load) |
| requests-list | 500 | 600.1 | 726.3 | 1363.3 | 1742 | 2092.5 | 0.00% | 100.00% | 200×12001 | met (p95 ≤ 2 s) |
| notifications | 500 | 1112.3 | 419.9 | 566.1 | 1132.8 | 1328.2 | 0.00% | 100.00% | 200×22246 | met (p95 ≤ 2 s) |
| dashboard | 500 | 311 | 1686.5 | 1940.2 | 2151.8 | 2221.4 | 0.00% | 100.00% | 200×6220 | met (p95 ≤ 2 s) |
| mixed | 500 | 555.7 | 805.1 | 1689.3 | 1853 | 4098.1 | 0.00% | 100.00% | 200×10614 201×500 | met (p95 ≤ 2 s) |

Server alive after the run: yes: the process is running and POST /auth/login answered 200 in 459 ms

Scenarios:

- **login**: POST /auth/login (bcrypt cost 10), rotating over the 200 seeded users
- **auth-me**: GET /auth/me, every role
- **checkin-checkout**: POST /attendance/check-in then check-out, a fresh pool account per cycle
- **requests-list**: GET /requests?limit=20, every role (scope by role)
- **notifications**: GET /notifications?limit=20, every role
- **dashboard**: GET /reports/dashboard as managers and HR
- **mixed**: Realistic mix (fixed weighted sequence of 100 requests per connection): notifications 20%, requests 15%, /auth/me 10%, org chart 10%, leave balance 10%, payroll 10%, attendance or team list 8%, tasks 7%, new leave request 5%, dashboard (employees: leave balance) 5%
