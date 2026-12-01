# Load test results

Run: 2026-12-01T05:32:31.353Z · 20 s measured per level after 5 s warm-up · timeout 10 s

Machine: 13th Gen Intel(R) Core(TM) i5-13420H (12 logical cores), 15.6 GB RAM, win32 10.0.26300, Node v24.21.0, MySQL 8.0.46. load generator, API server and MySQL (Docker, tmpfs) on the same machine.

| Scenario | Users | Req/s | p50 ms | p95 ms | p99 ms | Max ms | Errors | Availability | Status codes | Target (main pages ≤ 4 s, 99%) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---|
| login | 10 | 79.6 | 125.3 | 139.6 | 146.9 | 205.7 | 0.00% | 100.00% | 200×1591 | met (p95 ≤ 2 s) |
| login | 50 | 77.8 | 626.2 | 647.1 | 1042.1 | 1220.5 | 0.00% | 100.00% | 200×1556 | met (p95 ≤ 2 s) |
| login | 100 | 75.3 | 1252.9 | 1550.9 | 2290.9 | 2477.9 | 0.00% | 100.00% | 200×1505 | met (p95 ≤ 2 s) |
| login | 200 | 70.4 | 2505.6 | 4072.2 | 4770.8 | 4925.7 | 0.00% | 100.00% | 200×1408 | NOT met (p95 > 4 s) |
| auth-me | 10 | 1846 | 4.5 | 10.5 | 15.8 | 28.5 | 0.00% | 100.00% | 200×36919 | p95 ≤ 2 s (not a page load) |
| auth-me | 50 | 1796.7 | 24.1 | 51.6 | 68.3 | 100.8 | 0.00% | 100.00% | 200×35933 | p95 ≤ 2 s (not a page load) |
| auth-me | 100 | 1818.6 | 48.9 | 88.9 | 113.8 | 132.8 | 0.00% | 100.00% | 200×36371 | p95 ≤ 2 s (not a page load) |
| auth-me | 200 | 1762.8 | 99.4 | 193.9 | 227.7 | 310.4 | 0.00% | 100.00% | 200×35256 | p95 ≤ 2 s (not a page load) |
| attendance-list | 10 | 605.6 | 15.5 | 22.8 | 27.9 | 88.7 | 0.00% | 100.00% | 200×12112 | met (p95 ≤ 2 s) |
| attendance-list | 50 | 508.8 | 100.6 | 141.8 | 169 | 219.3 | 0.00% | 100.00% | 200×10175 | met (p95 ≤ 2 s) |
| attendance-list | 100 | 570.3 | 179.9 | 245.8 | 264.4 | 283.9 | 0.00% | 100.00% | 200×11406 | met (p95 ≤ 2 s) |
| attendance-list | 200 | 587.2 | 364 | 443.7 | 486.7 | 596.2 | 0.00% | 100.00% | 200×11744 | met (p95 ≤ 2 s) |
| checkin-checkout | 10 | 455.4 | 21 | 29 | 39.7 | 172.6 | 0.00% | 100.00% | 201×9107 | p95 ≤ 2 s (not a page load) |
| checkin-checkout | 50 | 532.5 | 90.8 | 117.9 | 143 | 187 | 0.00% | 100.00% | 201×10650 | p95 ≤ 2 s (not a page load) |
| checkin-checkout | 100 | 529.6 | 184.7 | 243.6 | 274.1 | 307.1 | 0.00% | 100.00% | 201×10591 | p95 ≤ 2 s (not a page load) |
| checkin-checkout | 200 | 490 | 379.7 | 483.2 | 1095.4 | 1137.1 | 0.00% | 100.00% | 201×9800 | p95 ≤ 2 s (not a page load) |
| requests-list | 10 | 750.1 | 11 | 25.2 | 34.6 | 81.1 | 0.00% | 100.00% | 200×15001 | met (p95 ≤ 2 s) |
| requests-list | 50 | 729 | 60.3 | 112.4 | 177.9 | 231.8 | 0.00% | 100.00% | 200×14580 | met (p95 ≤ 2 s) |
| requests-list | 100 | 708.4 | 122.7 | 236.8 | 324.4 | 415.6 | 0.00% | 100.00% | 200×14168 | met (p95 ≤ 2 s) |
| requests-list | 200 | 720.9 | 240.5 | 468.5 | 594 | 737.5 | 0.00% | 100.00% | 200×14418 | met (p95 ≤ 2 s) |
| requests-create | 10 | 287.5 | 33.5 | 44.7 | 58 | 117 | 0.00% | 100.00% | 201×5750 | p95 ≤ 2 s (not a page load) |
| requests-create | 50 | 290 | 165.5 | 208.6 | 255.7 | 278.8 | 0.00% | 100.00% | 201×5800 | p95 ≤ 2 s (not a page load) |
| requests-create | 100 | 265 | 346.7 | 504.3 | 702.1 | 714.8 | 0.00% | 100.00% | 201×5300 | p95 ≤ 2 s (not a page load) |
| requests-create | 200 | 262 | 736.9 | 864.8 | 946.6 | 1087.4 | 0.00% | 100.00% | 201×5239 | p95 ≤ 2 s (not a page load) |
| notifications | 10 | 1207.1 | 6.5 | 16.8 | 24.3 | 42.5 | 0.00% | 100.00% | 200×24142 | met (p95 ≤ 2 s) |
| notifications | 50 | 1227.3 | 35.1 | 73.3 | 97.1 | 147.2 | 0.00% | 100.00% | 200×24546 | met (p95 ≤ 2 s) |
| notifications | 100 | 1182.2 | 76 | 135.7 | 171 | 241.4 | 0.00% | 100.00% | 200×23644 | met (p95 ≤ 2 s) |
| notifications | 200 | 879.8 | 210.8 | 336 | 370.8 | 508 | 0.00% | 100.00% | 200×17595 | met (p95 ≤ 2 s) |
| dashboard | 10 | 452.9 | 18.7 | 38.5 | 43.1 | 69 | 0.00% | 100.00% | 200×9057 | met (p95 ≤ 2 s) |
| dashboard | 50 | 427 | 113.5 | 149.5 | 197.4 | 378 | 0.00% | 100.00% | 200×8539 | met (p95 ≤ 2 s) |
| dashboard | 100 | 405.8 | 249 | 292.7 | 397.2 | 535.1 | 0.00% | 100.00% | 200×8116 | met (p95 ≤ 2 s) |
| dashboard | 200 | 388.8 | 516.6 | 650 | 753.4 | 984.1 | 0.00% | 100.00% | 200×7776 | met (p95 ≤ 2 s) |
| payroll-me | 10 | 1111.1 | 7.6 | 16.9 | 24.4 | 50.6 | 0.00% | 100.00% | 200×22222 | met (p95 ≤ 2 s) |
| payroll-me | 50 | 1418.2 | 30.3 | 59.4 | 76 | 132.7 | 0.00% | 100.00% | 200×28363 | met (p95 ≤ 2 s) |
| payroll-me | 100 | 1484.2 | 59 | 115.3 | 160.6 | 213.6 | 0.00% | 100.00% | 200×29684 | met (p95 ≤ 2 s) |
| payroll-me | 200 | 1493.9 | 116.8 | 224.1 | 274 | 353.3 | 0.00% | 100.00% | 200×29878 | met (p95 ≤ 2 s) |
| mixed | 10 | 739.4 | 11.1 | 28.2 | 43.2 | 133.6 | 0.00% | 100.00% | 200×14047 201×740 | met (p95 ≤ 2 s) |
| mixed | 50 | 748.3 | 52.5 | 168.8 | 211.5 | 332.8 | 0.00% | 100.00% | 200×14235 201×730 | met (p95 ≤ 2 s) |
| mixed | 100 | 796.8 | 110.6 | 233.1 | 372.7 | 619.5 | 0.00% | 100.00% | 200×15155 201×781 | met (p95 ≤ 2 s) |
| mixed | 200 | 766.3 | 235.7 | 476.1 | 591.2 | 1222.9 | 0.00% | 100.00% | 200×14540 201×785 | met (p95 ≤ 2 s) |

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
