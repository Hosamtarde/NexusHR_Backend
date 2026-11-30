# Load test results

Run: 2026-11-30T19:57:06.993Z · 20 s measured per level after 5 s warm-up · timeout 10 s

Machine: 13th Gen Intel(R) Core(TM) i5-13420H (12 logical cores), 15.6 GB RAM, win32 10.0.26300, Node v24.21.0, MySQL 8.0.46. load generator, API server and MySQL (Docker, tmpfs) on the same machine.

| Scenario | Users | Req/s | p50 ms | p95 ms | p99 ms | Max ms | Errors | Availability | Status codes | Target (main pages ≤ 4 s, 99%) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---|
| login | 10 | 27.8 | 311.1 | 556.4 | 679.3 | 784.3 | 0.00% | 100.00% | 200×555 | met (p95 ≤ 2 s) |
| login | 50 | 25.9 | 1745.9 | 2646 | 3421.8 | 3577.2 | 0.00% | 100.00% | 200×518 | met (p95 ≤ 4 s) |
| login | 100 | 33 | 2626.8 | 5455 | 6429.2 | 6553.9 | 0.00% | 100.00% | 200×659 | NOT met (p95 > 4 s) |
| login | 200 | 4.4 | 9269.7 | 9948.9 | 9983.3 | 9983.3 | 73.15% | 26.85% | 200×87 timeouts×237 | NOT met (p95 > 4 s, availability below 99%) |
| auth-me | 10 | 415.7 | 21 | 45.7 | 79.1 | 147.7 | 0.00% | 100.00% | 200×8314 | p95 ≤ 2 s (not a page load) |
| auth-me | 50 | 460.5 | 97.1 | 176.5 | 219.8 | 521.8 | 0.00% | 100.00% | 200×9210 | p95 ≤ 2 s (not a page load) |
| auth-me | 100 | 478.2 | 192.2 | 328.9 | 393.3 | 458.4 | 0.00% | 100.00% | 200×9563 | p95 ≤ 2 s (not a page load) |
| auth-me | 200 | 476.4 | 401.4 | 564.7 | 741.1 | 845.9 | 0.00% | 100.00% | 200×9527 | p95 ≤ 2 s (not a page load) |
| attendance-list | 10 | 200.2 | 46 | 82.5 | 113 | 144.5 | 0.00% | 100.00% | 200×4003 | met (p95 ≤ 2 s) |
| attendance-list | 50 | 184.4 | 264.3 | 435.3 | 565.4 | 713.8 | 0.00% | 100.00% | 200×3688 | met (p95 ≤ 2 s) |
| attendance-list | 100 | 192.8 | 546.3 | 700.2 | 818.5 | 966.9 | 0.00% | 100.00% | 200×3855 | met (p95 ≤ 2 s) |
| attendance-list | 200 | 176.2 | 1214.1 | 1385.6 | 1745.4 | 1877.2 | 0.00% | 100.00% | 200×3523 | met (p95 ≤ 2 s) |
| checkin-checkout | 10 | 217.4 | 42.9 | 73.4 | 88 | 115.2 | 0.00% | 100.00% | 201×4348 | p95 ≤ 2 s (not a page load) |
| checkin-checkout | 50 | 255 | 189.7 | 264 | 315 | 367.9 | 0.00% | 100.00% | 201×5100 | p95 ≤ 2 s (not a page load) |
| checkin-checkout | 100 | 241.1 | 398.6 | 592 | 651.4 | 741.5 | 0.00% | 100.00% | 201×4822 | p95 ≤ 2 s (not a page load) |
| checkin-checkout | 200 | 272.3 | 729.5 | 884.1 | 932.5 | 968 | 0.00% | 100.00% | 201×5445 | p95 ≤ 2 s (not a page load) |
| requests-list | 10 | 240.7 | 37 | 69.5 | 104.3 | 139.9 | 0.00% | 100.00% | 200×4814 | met (p95 ≤ 2 s) |
| requests-list | 50 | 227.5 | 198.5 | 344.3 | 446.3 | 571.5 | 0.00% | 100.00% | 200×4550 | met (p95 ≤ 2 s) |
| requests-list | 100 | 234.4 | 390.3 | 705 | 828.9 | 1011.7 | 0.00% | 100.00% | 200×4688 | met (p95 ≤ 2 s) |
| requests-list | 200 | 232.3 | 788 | 1532.4 | 1640.8 | 1769.5 | 0.00% | 100.00% | 200×4645 | met (p95 ≤ 2 s) |
| requests-create | 10 | 107.5 | 90.6 | 133.8 | 158.7 | 168.5 | 0.00% | 100.00% | 201×2150 | p95 ≤ 2 s (not a page load) |
| requests-create | 50 | 111.2 | 449.5 | 552.9 | 595 | 620 | 0.00% | 100.00% | 201×2223 | p95 ≤ 2 s (not a page load) |
| requests-create | 100 | 110 | 878.9 | 1147 | 1228.7 | 1324.6 | 0.00% | 100.00% | 201×2200 | p95 ≤ 2 s (not a page load) |
| requests-create | 200 | 98.6 | 1884.6 | 2552.9 | 2729.5 | 2778.4 | 0.00% | 100.00% | 201×1972 | p95 ≤ 4 s (not a page load) |
| notifications | 10 | 365.9 | 24 | 48.5 | 70.7 | 114.7 | 0.00% | 100.00% | 200×7318 | met (p95 ≤ 2 s) |
| notifications | 50 | 368 | 126.6 | 212 | 250.7 | 433.6 | 0.00% | 100.00% | 200×7359 | met (p95 ≤ 2 s) |
| notifications | 100 | 356.5 | 255.9 | 417 | 870.3 | 1139 | 0.00% | 100.00% | 200×7130 | met (p95 ≤ 2 s) |
| notifications | 200 | 468.4 | 468.2 | 655.5 | 743.5 | 1042.9 | 0.00% | 100.00% | 200×9367 | met (p95 ≤ 2 s) |
| dashboard | 10 | 208.5 | 45.9 | 71.9 | 91.9 | 121.6 | 0.00% | 100.00% | 200×4170 | met (p95 ≤ 2 s) |
| dashboard | 50 | 195.9 | 254.7 | 353.2 | 547.6 | 653.2 | 0.00% | 100.00% | 200×3917 | met (p95 ≤ 2 s) |
| dashboard | 100 | 197.2 | 519 | 644.3 | 707.4 | 840.9 | 0.00% | 100.00% | 200×3944 | met (p95 ≤ 2 s) |
| dashboard | 200 | 191.2 | 1060.6 | 1242.3 | 1603.5 | 1719.8 | 0.00% | 100.00% | 200×3823 | met (p95 ≤ 2 s) |
| payroll-me | 10 | 407.4 | 21 | 45.7 | 67 | 444.5 | 0.00% | 100.00% | 200×8147 | met (p95 ≤ 2 s) |
| payroll-me | 50 | 394.3 | 112.8 | 219.1 | 302.8 | 425.7 | 0.00% | 100.00% | 200×7885 | met (p95 ≤ 2 s) |
| payroll-me | 100 | 397.5 | 230.6 | 394.2 | 448 | 493.8 | 0.00% | 100.00% | 200×7950 | met (p95 ≤ 2 s) |
| payroll-me | 200 | 415.2 | 467.7 | 616.8 | 696.8 | 915.9 | 0.00% | 100.00% | 200×8303 | met (p95 ≤ 2 s) |
| mixed | 10 | 370.7 | 21.6 | 61.9 | 93.5 | 386.5 | 0.00% | 100.00% | 200×7040 201×374 | met (p95 ≤ 2 s) |
| mixed | 50 | 414.4 | 97.3 | 274.1 | 386.1 | 595.3 | 0.00% | 100.00% | 200×7863 201×424 | met (p95 ≤ 2 s) |
| mixed | 100 | 354.5 | 245.7 | 526.5 | 843.8 | 1319 | 0.00% | 100.00% | 200×6709 201×381 | met (p95 ≤ 2 s) |
| mixed | 200 | 371.8 | 472.4 | 964.6 | 1334.7 | 2759.3 | 0.00% | 100.00% | 200×7036 201×400 | met (p95 ≤ 2 s) |

Scenarios:

- **login**: POST /auth/login (bcrypt cost 10), rotating over the 200 seeded users
- **auth-me**: GET /auth/me, every role
- **attendance-list**: GET /attendance?limit=20 as managers (subtree scope) and HR
- **checkin-checkout**: POST /attendance/check-in then check-out, a fresh pool account per cycle
- **requests-list**: GET /requests?limit=20, every role (scope by role)
- **requests-create**: POST /requests: a one-day leave (balance check + approver notifications)
- **notifications**: GET /notifications?limit=20, every role
- **dashboard**: GET /reports/dashboard as managers and HR
- **payroll-me**: GET /payroll/me, every role
- **mixed**: Realistic mix (fixed weighted sequence of 100 requests per connection): notifications 20%, requests 15%, /auth/me 10%, org chart 10%, leave balance 10%, payroll 10%, attendance or team list 8%, tasks 7%, new leave request 5%, dashboard (employees: leave balance) 5%
