# Adilabad dashboard data audit

129 errors found in the current dashboard data, checked against your raw files. Every one is fixed in the new build. Full list with evidence: data-errors.csv.

## The big ones

- **ECI 2023 party votes are wrong in all 10 ACs.** The old data kept only the winner and runner-up and put the third main party into "Others" (e.g. Khanapur shows BJP 0; ECI says 52,398). Fixed from the ECI Form-21 PDF, every candidate summed; totals tie to votes polled exactly.
- **AC populations are wrong in all 10 ACs** (e.g. Khanapur 257,386 → 278,541; Mudhole 314,414 → 301,519). Rebuilt village by village using the Delimitation Order 2008 rule that each AC is a set of whole 2011 tahsils.
- **47 villages sat in the wrong AC** (e.g. Thimmapur CT 13,485 people in Mudhole instead of Khanapur; Rebbana in Sirpur instead of Asifabad), from name-matching mistakes.
- **65 village IDs were shared by 136 different villages**, so the workspace could double count. Every village is now keyed by its unique Census 2011 code.
- **Naspur / Mancherial mandals swapped ~73,600 people** (Naspur, Singapur, Teegalpahad, Thallapalle CTs were counted in Mancherial). Mandal totals now follow the official TGRAC polygons.
- **20 mandals listed ACs they are not in** (e.g. Dandepalle linked to 4 ACs; it is wholly Mancherial). Only 4 mandals truly span two ACs: Bheemini, Kannepalli, Narsapur (G), Sirikonda.
- **Region Muslim population understated**: 181,309 (6.6%) shown; the Census 2011 tahsil file gives 275,970 (10.07%). Exact Muslim counts now for all 10 ACs, 2 districts and 25 mandals; elsewhere it is marked unavailable, not estimated.
- **8 BC sub-castes in the wrong or no group** (Tenugu/Mudhiraj 6,938 records → BC-D; Gouds 1,350 → BC-B; etc., per G.O.Ms.No.3 of 2014).
- **Caste data covered only part of the roll**: the old build used about 115,000 Nirmal roll records and none from Nirmal town. Now 213,005 of 219,752 records are tied to 116 Census villages (all 8 mandals incl. Nirmal town); the rest are hamlets with no confirmed parent village, shown per mandal (see roll-village-matching.csv).
- **"Gundla"** is left as its own sub-caste with no BC group, as you asked.

## By category

### Village AC (47)

| Where | Old / found | Corrected | Evidence |
|---|---|---|---|
| Mallapur (Adilabad Rural, 0 people) | Old dashboard: Khanapur (ST) | Adilabad | Adilabad tahsil belongs to Adilabad (Delimitation Order 2008); Census code 568977 |
| Gunjala (Bheempoor, 876 people) | Old dashboard: Asifabad (ST) | Boath (ST) | Tamsi tahsil belongs to Boath (ST) (Delimitation Order 2008); Census code 568954 |
| Pippaladhari (Boath, 449 people) | Old dashboard: Adilabad | Boath (ST) | Boath tahsil belongs to Boath (ST) (Delimitation Order 2008); Census code 569698 |
| Belluri (Gudihathnur, 291 people) | Old dashboard: Adilabad | Boath (ST) | Gudihathnoor tahsil belongs to Boath (ST) (Delimitation Order 2008); Census code 569167 |
| Tejapur (Gudihathnur, 134 people) | Old dashboard: Khanapur (ST) | Boath (ST) | Gudihathnoor tahsil belongs to Boath (ST) (Delimitation Order 2008); Census code 569168 |
| Boregaon (Ichoda, 1,504 people) | Old dashboard: Adilabad | Boath (ST) | Ichoda tahsil belongs to Boath (ST) (Delimitation Order 2008); Census code 569601 |
| Waghapur (Mavala, 1,407 people) | Old dashboard: Boath (ST) | Adilabad | Adilabad tahsil belongs to Adilabad (Delimitation Order 2008); Census code 569002 |
| Hasnapur (Utnur, 4,553 people) | Old dashboard: Boath (ST) | Khanapur (ST) | Utnoor tahsil belongs to Khanapur (ST) (Delimitation Order 2008); Census code 569563 |
| Umri (Utnur, 1,655 people) | Old dashboard: Adilabad | Khanapur (ST) | Utnoor tahsil belongs to Khanapur (ST) (Delimitation Order 2008); Census code 569565 |
| Sakhera (Utnur, 1,083 people) | Old dashboard: Boath (ST) | Khanapur (ST) | Utnoor tahsil belongs to Khanapur (ST) (Delimitation Order 2008); Census code 569567 |
| Nagapur (Utnur, 3,594 people) | Old dashboard: Boath (ST) | Khanapur (ST) | Utnoor tahsil belongs to Khanapur (ST) (Delimitation Order 2008); Census code 569579 |
| Gangapur (Utnur, 2,003 people) | Old dashboard: Boath (ST) | Khanapur (ST) | Utnoor tahsil belongs to Khanapur (ST) (Delimitation Order 2008); Census code 569586 |
| Heerapur (Utnur, 212 people) | Old dashboard: Boath (ST) | Khanapur (ST) | Utnoor tahsil belongs to Khanapur (ST) (Delimitation Order 2008); Census code 569588 |
| Ghanpur (Utnur, 1,127 people) | Old dashboard: Boath (ST) | Khanapur (ST) | Utnoor tahsil belongs to Khanapur (ST) (Delimitation Order 2008); Census code 569591 |
| Dubbaguda (Dahegaon, 0 people) | Old dashboard: Asifabad (ST) | Sirpur | Dahegaon tahsil belongs to Sirpur (Delimitation Order 2008); Census code 569881 |
| Arepalle (Kerameri, 0 people) | Old dashboard: Sirpur | Asifabad (ST) | Kerameri tahsil belongs to Asifabad (ST) (Delimitation Order 2008); Census code 569265 |
| Rebbana (Rebbena, 5,088 people) | Old dashboard: Sirpur | Asifabad (ST) | Rebbana tahsil belongs to Asifabad (ST) (Delimitation Order 2008); Census code 569787 |
| Kannepalle (Tiryani, 399 people) | Old dashboard: Sirpur | Asifabad (ST) | Tiryani tahsil belongs to Asifabad (ST) (Delimitation Order 2008); Census code 569996 |
| Vellapalle (Bheemaram, 0 people) | Old dashboard: Bellampalle (SC) | Chennur (SC) | Jaipur tahsil belongs to Chennur (SC) (Delimitation Order 2008); Census code 570620 |
| Bhimini (Bheemini, 2,436 people) | Old dashboard: Sirpur | Bellampalle (SC) | Bhimini tahsil belongs to Bellampalle (SC) (Delimitation Order 2008); Census code 569818 |
| Pothepalle (Bheemini, 0 people) | Old dashboard: Mancherial | Bellampalle (SC) | Bhimini tahsil belongs to Bellampalle (SC) (Delimitation Order 2008); Census code 569820 |
| Ramraopeta (Bheemini, 0 people) | Old dashboard: Chennur (SC) | Bellampalle (SC) | Bhimini tahsil belongs to Bellampalle (SC) (Delimitation Order 2008); Census code 569830 |
| Lingapur (Dandepalle, 1,742 people) | Old dashboard: Bellampalle (SC) | Mancherial | Dandepalle tahsil belongs to Mancherial (Delimitation Order 2008); Census code 570470 |
| Venkatapur (Dandepalle, 2,830 people) | Old dashboard: Khanapur (ST) | Mancherial | Dandepalle tahsil belongs to Mancherial (Delimitation Order 2008); Census code 570477 |
| Chintapalle (Dandepalle, 1,983 people) | Old dashboard: Chennur (SC) | Mancherial | Dandepalle tahsil belongs to Mancherial (Delimitation Order 2008); Census code 570478 |
| Kothapalle (Hajipur, 669 people) | Old dashboard: Bellampalle (SC) | Mancherial | Mancherial tahsil belongs to Mancherial (Delimitation Order 2008); Census code 570610 |
| Pegadapalle (Jaipur, 1,359 people) | Old dashboard: Bellampalle (SC) | Chennur (SC) | Jaipur tahsil belongs to Chennur (SC) (Delimitation Order 2008); Census code 570637 |
| Kannepalle (Kannepalli, 2,953 people) | Old dashboard: Chennur (SC) | Bellampalle (SC) | Bhimini tahsil belongs to Bellampalle (SC) (Delimitation Order 2008); Census code 569842 |
| Nagepalle (Kannepalli, 147 people) | Old dashboard: Sirpur | Bellampalle (SC) | Vemanpalle tahsil belongs to Bellampalle (SC) (Delimitation Order 2008); Census code 569886 |
| Rajaram (Kotapalle, 646 people) | Old dashboard: Bellampalle (SC) | Chennur (SC) | Kotapalle tahsil belongs to Chennur (SC) (Delimitation Order 2008); Census code 570554 |
| Rampur (Kotapalle, 1,059 people) | Old dashboard: Bellampalle (SC) | Chennur (SC) | Kotapalle tahsil belongs to Chennur (SC) (Delimitation Order 2008); Census code 570555 |
| Maddulapalle (Vemanpalle, 0 people) | Old dashboard: Chennur (SC) | Bellampalle (SC) | Vemanpalle tahsil belongs to Bellampalle (SC) (Delimitation Order 2008); Census code 569889 |
| Nagaram (Vemanpalle, 468 people) | Old dashboard: Mancherial | Bellampalle (SC) | Vemanpalle tahsil belongs to Bellampalle (SC) (Delimitation Order 2008); Census code 569891 |
| Bommena (Vemanpalle, 225 people) | Old dashboard: Khanapur (ST) | Bellampalle (SC) | Vemanpalle tahsil belongs to Bellampalle (SC) (Delimitation Order 2008); Census code 569893 |
| Baddampalle (Vemanpalle, 286 people) | Old dashboard: Khanapur (ST) | Bellampalle (SC) | Vemanpalle tahsil belongs to Bellampalle (SC) (Delimitation Order 2008); Census code 569895 |
| Mallapur (Dasturabad, 715 people) | Old dashboard: Nirmal | Khanapur (ST) | Kaddam (Peddur) tahsil belongs to Khanapur (ST) (Delimitation Order 2008); Census code 570050 |
| Rampur (Kaddampeddur, 230 people) | Old dashboard: Nirmal | Khanapur (ST) | Kaddam (Peddur) tahsil belongs to Khanapur (ST) (Delimitation Order 2008); Census code 570037 |
| Narsapur (Kaddampeddur, 1,102 people) | Old dashboard: Nirmal | Khanapur (ST) | Kaddam (Peddur) tahsil belongs to Khanapur (ST) (Delimitation Order 2008); Census code 570058 |
| Thimmapur (CT) (Khanapur, 13,485 people) | Old dashboard: Mudhole | Khanapur (ST) | Khanapur tahsil belongs to Khanapur (ST) (Delimitation Order 2008); Census code 570458 |
| Kankapur (Laxmanchanda, 1,505 people) | Old dashboard: Mudhole | Nirmal | Laxmanchanda tahsil belongs to Nirmal (Delimitation Order 2008); Census code 570373 |
| Potpalle (B) (Laxmanchanda, 135 people) | Old dashboard: Mudhole | Nirmal | Laxmanchanda tahsil belongs to Nirmal (Delimitation Order 2008); Census code 570388 |
| Rajura (Lokeshwaram, 3,064 people) | Old dashboard: Khanapur (ST) | Mudhole | Lokeswaram tahsil belongs to Mudhole (Delimitation Order 2008); Census code 570282 |
| Lingapur (Mamda, 647 people) | Old dashboard: Khanapur (ST) | Nirmal | Mamda tahsil belongs to Nirmal (Delimitation Order 2008); Census code 570404 |
| Venkatapur (Mamda, 254 people) | Old dashboard: Mudhole | Nirmal | Mamda tahsil belongs to Nirmal (Delimitation Order 2008); Census code 570426 |
| Burugupalle (G) (Narsapur_G, 1,182 people) | Old dashboard: Nirmal | Mudhole | Kuntala tahsil belongs to Mudhole (Delimitation Order 2008); Census code 570108 |
| Medpalle (Nirmal Rural, 1,418 people) | Old dashboard: Khanapur (ST) | Nirmal | Nirmal tahsil belongs to Nirmal (Delimitation Order 2008); Census code 570338 |
| Venkatapur (R) (Nirmal Rural, 1,762 people) | Old dashboard: Mudhole | Nirmal | Nirmal tahsil belongs to Nirmal (Delimitation Order 2008); Census code 570359 |

### ECI 2023 results (20)

| Where | Old / found | Corrected | Evidence |
|---|---|---|---|
| Sirpur — INC votes | 0 | 8,427 | ECI Form-21 detailed results, AC 1 (INC candidate total; old file kept only winner + runner-up and lumped the third party into Others) |
| Sirpur — Others votes | 62,564 | 54,137 | ECI Form-21 detailed results, AC 1 (Others candidate total; old file kept only winner + runner-up and lumped the third party into Others) |
| Chennur (SC) — BJP votes | 0 | 3,375 | ECI Form-21 detailed results, AC 2 (BJP candidate total; old file kept only winner + runner-up and lumped the third party into Others) |
| Chennur (SC) — Others votes | 14,663 | 11,288 | ECI Form-21 detailed results, AC 2 (Others candidate total; old file kept only winner + runner-up and lumped the third party into Others) |
| Bellampalle (SC) — BJP votes | 0 | 3,812 | ECI Form-21 detailed results, AC 3 (BJP candidate total; old file kept only winner + runner-up and lumped the third party into Others) |
| Bellampalle (SC) — Others votes | 14,307 | 10,495 | ECI Form-21 detailed results, AC 3 (Others candidate total; old file kept only winner + runner-up and lumped the third party into Others) |
| Mancherial — BRS votes | 0 | 37,989 | ECI Form-21 detailed results, AC 4 (BRS candidate total; old file kept only winner + runner-up and lumped the third party into Others) |
| Mancherial — Others votes | 46,736 | 8,747 | ECI Form-21 detailed results, AC 4 (Others candidate total; old file kept only winner + runner-up and lumped the third party into Others) |
| Asifabad (ST) — BJP votes | 0 | 6,613 | ECI Form-21 detailed results, AC 5 (BJP candidate total; old file kept only winner + runner-up and lumped the third party into Others) |
| Asifabad (ST) — Others votes | 41,372 | 34,759 | ECI Form-21 detailed results, AC 5 (Others candidate total; old file kept only winner + runner-up and lumped the third party into Others) |
| Khanapur (ST) — BJP votes | 0 | 52,398 | ECI Form-21 detailed results, AC 6 (BJP candidate total; old file kept only winner + runner-up and lumped the third party into Others) |
| Khanapur (ST) — Others votes | 61,201 | 8,803 | ECI Form-21 detailed results, AC 6 (Others candidate total; old file kept only winner + runner-up and lumped the third party into Others) |
| Adilabad — INC votes | 0 | 47,724 | ECI Form-21 detailed results, AC 7 (INC candidate total; old file kept only winner + runner-up and lumped the third party into Others) |
| Adilabad — Others votes | 60,128 | 12,404 | ECI Form-21 detailed results, AC 7 (Others candidate total; old file kept only winner + runner-up and lumped the third party into Others) |
| Boath (ST) — INC votes | 0 | 32,797 | ECI Form-21 detailed results, AC 8 (INC candidate total; old file kept only winner + runner-up and lumped the third party into Others) |
| Boath (ST) — Others votes | 43,234 | 10,437 | ECI Form-21 detailed results, AC 8 (Others candidate total; old file kept only winner + runner-up and lumped the third party into Others) |
| Nirmal — INC votes | 0 | 28,642 | ECI Form-21 detailed results, AC 9 (INC candidate total; old file kept only winner + runner-up and lumped the third party into Others) |
| Nirmal — Others votes | 34,834 | 6,192 | ECI Form-21 detailed results, AC 9 (Others candidate total; old file kept only winner + runner-up and lumped the third party into Others) |
| Mudhole — INC votes | 0 | 15,588 | ECI Form-21 detailed results, AC 10 (INC candidate total; old file kept only winner + runner-up and lumped the third party into Others) |
| Mudhole — Others votes | 29,697 | 14,109 | ECI Form-21 detailed results, AC 10 (Others candidate total; old file kept only winner + runner-up and lumped the third party into Others) |

### Mandal AC links (20)

| Where | Old / found | Corrected | Evidence |
|---|---|---|---|
| Bheempoor | old ACs Boath (ST), Asifabad (ST) | Boath (ST) | ACs of the villages in the mandal under the Delimitation Order 2008 tahsil rule |
| Boath | old ACs Boath (ST), Adilabad | Boath (ST) | ACs of the villages in the mandal under the Delimitation Order 2008 tahsil rule |
| Dandepalle | old ACs Mancherial, Khanapur (ST), Chennur (SC), Bellampalle (SC) | Mancherial | ACs of the villages in the mandal under the Delimitation Order 2008 tahsil rule |
| Gudihathnur | old ACs Boath (ST), Adilabad, Khanapur (ST) | Boath (ST) | ACs of the villages in the mandal under the Delimitation Order 2008 tahsil rule |
| Hajipur | old ACs Mancherial, Bellampalle (SC) | Mancherial | ACs of the villages in the mandal under the Delimitation Order 2008 tahsil rule |
| Ichoda | old ACs Boath (ST), Adilabad | Boath (ST) | ACs of the villages in the mandal under the Delimitation Order 2008 tahsil rule |
| Jaipur | old ACs Chennur (SC), Bellampalle (SC) | Chennur (SC) | ACs of the villages in the mandal under the Delimitation Order 2008 tahsil rule |
| Kaddampeddur | old ACs Khanapur (ST), Nirmal | Khanapur (ST) | ACs of the villages in the mandal under the Delimitation Order 2008 tahsil rule |
| Kannepalli | old ACs Bellampalle (SC), Chennur (SC), Sirpur | Bellampalle (SC), Sirpur | ACs of the villages in the mandal under the Delimitation Order 2008 tahsil rule |
| Khanapur | old ACs Khanapur (ST), Mudhole | Khanapur (ST) | ACs of the villages in the mandal under the Delimitation Order 2008 tahsil rule |
| Kotapalle | old ACs Chennur (SC), Bellampalle (SC) | Chennur (SC) | ACs of the villages in the mandal under the Delimitation Order 2008 tahsil rule |
| Laxmanchanda | old ACs Nirmal, Mudhole | Nirmal | ACs of the villages in the mandal under the Delimitation Order 2008 tahsil rule |
| Lokeshwaram | old ACs Mudhole, Khanapur (ST) | Mudhole | ACs of the villages in the mandal under the Delimitation Order 2008 tahsil rule |
| Mamda | old ACs Nirmal, Khanapur (ST), Mudhole | Nirmal | ACs of the villages in the mandal under the Delimitation Order 2008 tahsil rule |
| Mavala | old ACs Adilabad, Boath (ST) | Adilabad | ACs of the villages in the mandal under the Delimitation Order 2008 tahsil rule |
| Nirmal Rural | old ACs Nirmal, Mudhole, Khanapur (ST) | Nirmal | ACs of the villages in the mandal under the Delimitation Order 2008 tahsil rule |
| Rebbena | old ACs Asifabad (ST), Sirpur | Asifabad (ST) | ACs of the villages in the mandal under the Delimitation Order 2008 tahsil rule |
| Tiryani | old ACs Asifabad (ST), Sirpur | Asifabad (ST) | ACs of the villages in the mandal under the Delimitation Order 2008 tahsil rule |
| Utnur | old ACs Khanapur (ST), Boath (ST), Adilabad | Khanapur (ST) | ACs of the villages in the mandal under the Delimitation Order 2008 tahsil rule |
| Vemanpalle | old ACs Bellampalle (SC), Khanapur (ST), Mancherial | Bellampalle (SC) | ACs of the villages in the mandal under the Delimitation Order 2008 tahsil rule |

### AC population (10)

| Where | Old / found | Corrected | Evidence |
|---|---|---|---|
| Sirpur | 284,212 | 276,142 | Sum of Census 2011 villages of tahsils assigned to Sirpur by the Delimitation Order 2008 (179 villages) |
| Chennur (SC) | 239,862 | 237,990 | Sum of Census 2011 villages of tahsils assigned to Chennur (SC) by the Delimitation Order 2008 (117 villages) |
| Bellampalle (SC) | 214,574 | 215,614 | Sum of Census 2011 villages of tahsils assigned to Bellampalle (SC) by the Delimitation Order 2008 (156 villages) |
| Mancherial | 288,887 | 295,643 | Sum of Census 2011 villages of tahsils assigned to Mancherial by the Delimitation Order 2008 (79 villages) |
| Asifabad (ST) | 289,205 | 293,816 | Sum of Census 2011 villages of tahsils assigned to Asifabad (ST) by the Delimitation Order 2008 (313 villages) |
| Khanapur (ST) | 257,386 | 278,541 | Sum of Census 2011 villages of tahsils assigned to Khanapur (ST) by the Delimitation Order 2008 (169 villages) |
| Adilabad | 287,052 | 284,560 | Sum of Census 2011 villages of tahsils assigned to Adilabad by the Delimitation Order 2008 (145 villages) |
| Boath (ST) | 274,927 | 264,202 | Sum of Census 2011 villages of tahsils assigned to Boath (ST) by the Delimitation Order 2008 (235 villages) |
| Nirmal | 290,720 | 293,212 | Sum of Census 2011 villages of tahsils assigned to Nirmal by the Delimitation Order 2008 (152 villages) |
| Mudhole | 314,414 | 301,519 | Sum of Census 2011 villages of tahsils assigned to Mudhole by the Delimitation Order 2008 (204 villages) |

### BC classification (8)

| Where | Old / found | Corrected | Evidence |
|---|---|---|---|
| Sub-caste 'Tenugu / Mudhiraj' | Grouped as 'unclassified' (6,938 roll records) | BC-D | Telangana BC list, G.O.Ms.No.3 dt 14.08.2014: BC-D 79 Mudiraj, Mutrasi, Tenugollu. |
| Sub-caste 'Gouds' | Grouped as 'unclassified' (1,350 roll records) | BC-B | Telangana BC list, G.O.Ms.No.3 dt 14.08.2014: BC-B 46 Goud (incl. Gamalla, Goundla). |
| Sub-caste 'Pusavarla' | Grouped as 'unclassified' (83 roll records) | BC-A | Telangana BC list, G.O.Ms.No.3 dt 14.08.2014: BC-A 43 Poosala. |
| Sub-caste 'Arya Marata' | Grouped as 'unclassified' (4 roll records) | BC-B | Telangana BC list, G.O.Ms.No.3 dt 14.08.2014: BC-B 64 Are Marathi, Maratha (Non-Brahmin). |
| Sub-caste 'Bukka Ayyawar' | Grouped as 'unclassified' (2 roll records) | BC-A | Telangana BC list, G.O.Ms.No.3 dt 14.08.2014: BC-A 38 Bukka Ayyavaru. |
| Sub-caste 'Kamsali/Vishwabrahmin / Vadrangi / Vadla / Kammari / Ausala' | Grouped as 'unclassified' (3 roll records) | BC-B | Telangana BC list, G.O.Ms.No.3 dt 14.08.2014: BC-B 61 Viswabrahmin. |
| Sub-caste 'Kunapulla' | Grouped as 'unclassified' (24 roll records) | BC-A | Telangana BC list, G.O.Ms.No.3 dt 14.08.2014: BC-A 34 Kunapuli. |
| Sub-caste 'Uppari' | Grouped as 'unclassified' (1 roll records) | BC-D | Telangana BC list, G.O.Ms.No.3 dt 14.08.2014: BC-D 86 Uppara or Sagara. |

### Mandal assignment (7)

| Where | Old / found | Corrected | Evidence |
|---|---|---|---|
| Khanapoor (569015), 1,216 people | Village GIS layer draws it inside Adilabad Urban mandal | Adilabad Rural (unchanged) | Census reorg workbook (G.O.Ms.No.221) and Analasys both place it in Adilabad Rural; kept there, polygon drawn where the GIS has it. |
| Teegalpahad (CT) (570612) | Census reorg workbook puts it in Mancherial | Naspur | Official TGRAC village polygon for code 570612 lies in Naspur mandal (the map and the totals must agree). |
| Naspur (CT) (570613) | Census reorg workbook puts it in Mancherial | Naspur | Official TGRAC village polygon for code 570613 lies in Naspur mandal (the map and the totals must agree). |
| Thallapalle (CT) (570614) | Census reorg workbook puts it in Mancherial | Naspur | Official TGRAC village polygon for code 570614 lies in Naspur mandal (the map and the totals must agree). |
| Singapur (CT) (570615) | Census reorg workbook puts it in Mancherial | Naspur | Official TGRAC village polygon for code 570615 lies in Naspur mandal (the map and the totals must agree). |
| Bopparam (570364) | Census reorg workbook puts it in Nirmal U | Soan | Official TGRAC village polygon for code 570364 lies in Soan mandal (the map and the totals must agree). |
| Lolam (570365) | Census reorg workbook puts it in Nirmal U | Soan | Official TGRAC village polygon for code 570365 lies in Soan mandal (the map and the totals must agree). |

### Mandal totals (6)

| Where | Old / found | Corrected | Evidence |
|---|---|---|---|
| Mancherial | old population 160,528 | 86,911 | Sum of Census 2011 PCA village rows (tgrac mandal membership) |
| Mancherial | old sc 26,225 | 10,121 | Sum of Census 2011 PCA village rows (tgrac mandal membership) |
| Mancherial | old st 3,682 | 1,410 | Sum of Census 2011 PCA village rows (tgrac mandal membership) |
| Naspur | old population 3,024 | 76,641 | Sum of Census 2011 PCA village rows (tgrac mandal membership) |
| Naspur | old sc 726 | 16,830 | Sum of Census 2011 PCA village rows (tgrac mandal membership) |
| Naspur | old st 23 | 2,295 | Sum of Census 2011 PCA village rows (tgrac mandal membership) |

### Mandal population (4)

| Where | Old / found | Corrected | Evidence |
|---|---|---|---|
| Adilabad Rural | Mandal GIS layer attribute TOT_P 37,704 | 38,920 | Sum of Census 2011 PCA villages assigned to the mandal (GIS attribute appears to exclude or double-count towns) |
| Adilabad Urban | Mandal GIS layer attribute TOT_P 118,383 | 117,167 | Sum of Census 2011 PCA villages assigned to the mandal (GIS attribute appears to exclude or double-count towns) |
| Bellampalle | Mandal GIS layer attribute TOT_P 82,780 | 80,897 | Sum of Census 2011 PCA villages assigned to the mandal (GIS attribute appears to exclude or double-count towns) |
| Kasipet | Mandal GIS layer attribute TOT_P 30,866 | 32,749 | Sum of Census 2011 PCA villages assigned to the mandal (GIS attribute appears to exclude or double-count towns) |

### AC assignment (2)

| Where | Old / found | Corrected | Evidence |
|---|---|---|---|
| Waghapur (569002), Adilabad tahsil | Village GIS layer tags it 'BOATH (ST)' | Adilabad | Delimitation Order 2008 assigns the whole Adilabad tahsil to Adilabad; every other village of the tahsil in the same GIS layer is Adilabad. |
| Gouri (569263), Kerameri tahsil | Village GIS layer tags it 'ADILABAD (ST)' | Asifabad (ST) | Delimitation Order 2008 assigns the whole Kerameri tahsil to Asifabad (ST); every other village of the tahsil in the same GIS layer is Asifabad (ST). |

### Muslim population (2)

| Where | Old / found | Corrected | Evidence |
|---|---|---|---|
| Dahegaon tahsil | Workbook lists the whole tahsil (34,712) under Komaram Bheem only | Used as one whole-tahsil unit | Census 2011 splits it across districts; parts sum to 34,712. Exact only for areas holding the whole tahsil (e.g. Sirpur AC). |
| Region total | 181,309 (6.61%) — partial coverage presented as the region total | 275,970 (10.07%) | Sum of all 52 tahsil rows for the four districts in muslim population state (1).xlsx |

### Caste profile coverage (1)

| Where | Old / found | Corrected | Evidence |
|---|---|---|---|
| Nirmal roll (8 mandals) | Old dashboard used 114,970 roll records at village level (none for Nirmal town) | 213,005 of 219,752 records now tied to 116 Census villages; 6,747 records in hamlets with no confirmed parent village shown at mandal level only | Master file Final Nirmal.xlsx, 219,763 rows, 11 duplicate EPIC IDs removed; roll village names matched to Census names (see roll-village-matching.csv) |

### Caste roll (1)

| Where | Old / found | Corrected | Evidence |
|---|---|---|---|
| Master file Final Nirmal.xlsx | 11 voters appear twice (same EPIC ID) | Counted once | EPIC ID is unique per elector |

### Village identity (1)

| Where | Old / found | Corrected | Evidence |
|---|---|---|---|
| 65 village ids in the old dataset | 65 ids are shared by 136 different village rows (ids were polygon ids, not Census codes) | Every village now keyed by its unique Census 2011 code (Bellampalle (M) split into 802900-A / -B) | Census 2011 PCA location code; workspace de-duplication depends on a unique key |
