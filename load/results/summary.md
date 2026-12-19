# Load test results

Run: 2026-12-18T19:34:27.958Z · 20 s measured per level after 5 s warm-up · timeout 10 s

Machine: 13th Gen Intel(R) Core(TM) i5-13420H (12 logical cores), 15.6 GB RAM, win32 10.0.26300, Node v24.21.0, MySQL 8.0.46. load generator, API server and MySQL (Docker, tmpfs) on the same machine.

| Scenario | Users | Req/s | p50 ms | p95 ms | p99 ms | Max ms | Errors | Availability | Status codes | Target (main pages ≤ 4 s, 99%) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---|
| login | 10 | 76.9 | 129.9 | 148 | 161.2 | 246.6 | 0.00% | 100.00% | 200×1537 | met (p95 ≤ 2 s) |
| login | 50 | 75 | 648.8 | 679 | 1079.6 | 1268.3 | 0.00% | 100.00% | 200×1499 | met (p95 ≤ 2 s) |
| login | 100 | 73 | 1286.7 | 1613.4 | 2365.2 | 2548.5 | 0.00% | 100.00% | 200×1460 | met (p95 ≤ 2 s) |
| login | 200 | 67.2 | 2605.8 | 4270.5 | 4960 | 5139.6 | 0.00% | 100.00% | 200×1343 | NOT met (p95 > 4 s) |
| auth-me | 10 | 1611.2 | 5.5 | 9.6 | 12.9 | 24.4 | 0.00% | 100.00% | 200×32224 | p95 ≤ 2 s (not a page load) |
| auth-me | 50 | 1669.8 | 26.9 | 45.9 | 60.3 | 82.6 | 0.00% | 100.00% | 200×33396 | p95 ≤ 2 s (not a page load) |
| auth-me | 100 | 1473.5 | 56.8 | 101.9 | 127.8 | 140.4 | 0.00% | 100.00% | 200×29469 | p95 ≤ 2 s (not a page load) |
| auth-me | 200 | 1232.9 | 172.4 | 251.9 | 289.3 | 300.1 | 0.00% | 100.00% | 200×24658 | p95 ≤ 2 s (not a page load) |
| attendance-list | 10 | 493.6 | 18.2 | 29.1 | 38.2 | 101.1 | 0.00% | 100.00% | 200×9872 | met (p95 ≤ 2 s) |
| attendance-list | 50 | 547.5 | 94.2 | 125.3 | 155.5 | 200.1 | 0.00% | 100.00% | 200×10949 | met (p95 ≤ 2 s) |
| attendance-list | 100 | 535.8 | 192.6 | 261 | 380.5 | 556.5 | 0.00% | 100.00% | 200×10716 | met (p95 ≤ 2 s) |
| attendance-list | 200 | 468.7 | 406.8 | 650.7 | 831.5 | 1143.1 | 0.00% | 100.00% | 200×9373 | met (p95 ≤ 2 s) |
| checkin-checkout | 10 | 383.8 | 23.9 | 41.8 | 48.5 | 73.2 | 0.00% | 100.00% | 201×7676 | p95 ≤ 2 s (not a page load) |
| checkin-checkout | 50 | 468 | 101 | 143.1 | 174.1 | 206.4 | 0.00% | 100.00% | 201×9360 | p95 ≤ 2 s (not a page load) |
| checkin-checkout | 100 | 422.5 | 213.3 | 343.6 | 373.2 | 393.9 | 0.00% | 100.00% | 201×8450 | p95 ≤ 2 s (not a page load) |
| checkin-checkout | 200 | 373 | 521.8 | 716.2 | 741.1 | 766.3 | 0.00% | 100.00% | 201×7460 | p95 ≤ 2 s (not a page load) |
| requests-list | 10 | 609.1 | 14.7 | 27.2 | 36.5 | 63.9 | 0.00% | 100.00% | 200×12181 | met (p95 ≤ 2 s) |
| requests-list | 50 | 655.2 | 65.6 | 121.8 | 168 | 256.3 | 0.00% | 100.00% | 200×13103 | met (p95 ≤ 2 s) |
| requests-list | 100 | 695.5 | 125.8 | 237.5 | 313.1 | 462.9 | 0.00% | 100.00% | 200×13909 | met (p95 ≤ 2 s) |
| requests-list | 200 | 739.9 | 237.3 | 468 | 552.1 | 734.1 | 0.00% | 100.00% | 200×14798 | met (p95 ≤ 2 s) |
| requests-create | 10 | 229 | 37.3 | 67 | 87 | 107.9 | 0.00% | 100.00% | 201×4580 | p95 ≤ 2 s (not a page load) |
| requests-create | 50 | 272.5 | 174.4 | 223.2 | 298.3 | 346.9 | 0.00% | 100.00% | 201×5450 | p95 ≤ 2 s (not a page load) |
| requests-create | 100 | 210 | 478 | 657.4 | 747.2 | 801.4 | 0.00% | 100.00% | 201×4200 | p95 ≤ 2 s (not a page load) |
| requests-create | 200 | 230 | 770.3 | 1210.2 | 1276.8 | 1624.5 | 0.00% | 100.00% | 201×4600 | p95 ≤ 2 s (not a page load) |
| notifications | 10 | 838.8 | 11.6 | 18.9 | 27.7 | 44.9 | 0.00% | 100.00% | 200×16775 | met (p95 ≤ 2 s) |
| notifications | 50 | 890.9 | 57.2 | 82.4 | 120.3 | 168.8 | 0.00% | 100.00% | 200×17818 | met (p95 ≤ 2 s) |
| notifications | 100 | 1103.1 | 81.2 | 136 | 180.3 | 209.2 | 0.00% | 100.00% | 200×22061 | met (p95 ≤ 2 s) |
| notifications | 200 | 978.9 | 187.4 | 280.3 | 333.4 | 502.6 | 0.00% | 100.00% | 200×19577 | met (p95 ≤ 2 s) |
| dashboard | 10 | 328 | 28.6 | 49.6 | 58.1 | 79 | 0.00% | 100.00% | 200×6559 | met (p95 ≤ 2 s) |
| dashboard | 50 | 381.4 | 127.4 | 185.7 | 202.8 | 221.7 | 0.00% | 100.00% | 200×7627 | met (p95 ≤ 2 s) |
| dashboard | 100 | 366.3 | 261.1 | 385.9 | 407.5 | 443.3 | 0.00% | 100.00% | 200×7325 | met (p95 ≤ 2 s) |
| dashboard | 200 | 364.8 | 536.5 | 750.8 | 1052.9 | 1156.8 | 0.00% | 100.00% | 200×7295 | met (p95 ≤ 2 s) |
| payroll-me | 10 | 1134.4 | 7.8 | 14 | 19.6 | 33.8 | 0.00% | 100.00% | 200×22687 | met (p95 ≤ 2 s) |
| payroll-me | 50 | 1259.5 | 34 | 59.9 | 84.3 | 117.4 | 0.00% | 100.00% | 200×25190 | met (p95 ≤ 2 s) |
| payroll-me | 100 | 1193.1 | 71.4 | 127.8 | 154.3 | 227.9 | 0.00% | 100.00% | 200×23861 | met (p95 ≤ 2 s) |
| payroll-me | 200 | 1126 | 160.4 | 249.6 | 287 | 422.6 | 0.00% | 100.00% | 200×22519 | met (p95 ≤ 2 s) |
| mixed | 10 | 635.4 | 12.6 | 33.5 | 52.7 | 119.7 | 0.00% | 100.00% | 200×12075 201×632 | met (p95 ≤ 2 s) |
| mixed | 50 | 595.8 | 68 | 195.6 | 276.7 | 437 | 0.00% | 100.00% | 200×11335 201×581 | met (p95 ≤ 2 s) |
| mixed | 100 | 635.7 | 133.2 | 323.3 | 487.8 | 958.7 | 0.00% | 100.00% | 200×12048 201×665 | met (p95 ≤ 2 s) |
| mixed | 200 | 686.9 | 280 | 473 | 632.8 | 1323 | 0.00% | 100.00% | 200×13137 201×601 | met (p95 ≤ 2 s) |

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
