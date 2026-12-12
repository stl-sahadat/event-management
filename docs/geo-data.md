# Bangladesh Geospatial Hierarchy Data Documentation

## Overview

This repository contains geospatial hierarchy data for the People's Republic of Bangladesh down to the Union Parishad level. The dataset encompasses four administrative levels:

| Level       | Administrative Unit | Count | Primary Code / ID Format         | Parent Link |
| :---------- | :------------------ | :---- | :------------------------------- | :---------- |
| **Level 1** | Division (বিভাগ)    | 8     | BBS Code (`BD10` - `BD60`)       | _None_      |
| **Level 2** | District (জেলা)     | 64    | BBS Code (`BD1004` etc.)         | Division ID |
| **Level 3** | Upazila (উপজেলা)    | 495   | BBS Code (`BD10040009` etc.)     | District ID |
| **Level 4** | Union (ইউনিয়ন)      | 4,540 | BBS Code (`BD20194095`) / BDU ID | Upazila ID  |

Total Geo Units: **5,107**

---

## Data Sources & Licensing

### 1. Divisions, Districts, and Upazilas (Levels 1 - 3)

- **Source**: Open Admin Data — Bangladesh Administrative Divisions
- **Repository**: [open-admin-data/bangladesh-administrative-divisions](https://github.com/open-admin-data/bangladesh-administrative-divisions)
- **License**: Creative Commons Attribution 4.0 International (CC-BY-4.0)

### 2. Unions (Level 4)

- **Source**: Bangladesh Geocode by Nuhil Mehdy
- **Repository**: [nuhil/bangladesh-geocode](https://github.com/nuhil/bangladesh-geocode)
- **File**: `unions/unions.json` (mapped via `upazilas/upazilas.json` to BBS codes)
- **License**: MIT License

#### License Grant (MIT License)

```text
The MIT License (MIT)

Copyright (c) 2014 Nuhil Mehdy

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## Data Structure and Hierarchy Mapping

All 4,540 unions have been mapped into `prisma/data/hierarchy.json` under their parent upazila's `union` array.

Each union entry follows the schema:

```json
{
  "id": "BD20194095",
  "name": {
    "local": "সুবিল",
    "en": "Subil",
    "slug": "subil-bd20194095"
  },
  "code": {
    "id": "BD20194095",
    "bbs": "BD20194095"
  },
  "url": "subilup.comilla.gov.bd"
}
```

- `id`: BBS code when assigned by BBS, or deterministic `BDU` + 6-digit padded number (`BDU000001` - `BDU004540`) for entries lacking an official BBS code.
- `name.local`: Official Bengali name of the union.
- `name.en`: Official English name of the union.
- `code.bbs`: BBS GeoCode if available.
- `url`: Official Bangladesh National Portal URL (`*.gov.bd`) if registered.

---

## CSV Import Template & Extensibility

In addition to the pre-bundled JSON hierarchy, a CSV import pipeline is provided for manual additions or administrative redistricting updates.

### File Location

- Template: `prisma/data/unions-template.csv`
- Script: `scripts/import-unions-csv.ts`

### CSV Schema Header

```csv
id,name,nameBn,upazilaId,bbsCode,url
```

### Column Specification

- `id` (required, unique): String identifier for the union (e.g. `BD20194095` or `BDU000001`).
- `name` (required): English name of the union.
- `nameBn` (required): Bengali (Bangla) name of the union.
- `upazilaId` (required): Valid parent upazila identifier matching an existing `GeoUnit` record where `type = 'upazila'`.
- `bbsCode` (optional): BBS geocode if available.
- `url` (optional): Bangladesh National Portal URL.

### Running the CSV Importer

```bash
npx ts-node scripts/import-unions-csv.ts [path/to/unions.csv]
```

The script runs idempotently using `upsert` or `ON CONFLICT (id) DO UPDATE` to ensure safe, repeatable execution.

---

## Verification Metrics

- **Division Count**: 8
- **District Count**: 64
- **Upazila Count**: 495
- **Union Count**: 4,540
- **Orphaned Records**: 0 (100% of districts link to valid divisions, 100% of upazilas link to valid districts, 100% of unions link to valid upazilas)
- **Idempotency**: Running `prisma/seed.ts` multiple times generates no duplicate records and maintains consistent row counts.
