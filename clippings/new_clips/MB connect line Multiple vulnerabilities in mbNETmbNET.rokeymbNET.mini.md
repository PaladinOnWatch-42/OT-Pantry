---
title: "MB connect line: Multiple vulnerabilities in mbNET/mbNET.rokey/mbNET.mini"
source: "https://certvde.com/en/advisories/VDE-2026-080/"
author:
published:
created: 2027-01-01
description:
tags:
  - "clippings"
---
[[VDE-2026-080.pdf]]

VDE-2026-080

Last update

12/03/2026 10:00

Published at

12/03/2026 10:00

Vendor(s)

MB connect line GmbH

External ID

VDE-2026-080

CSAF Document

[Download](https://mbconnectline.csaf-tp.certvde.com/.well-known/csaf/white/2026/vde-2026-080.json)

## Summary

Multiple vulnerabilities have been discovered in MB connect line mbNET/mbNET.rokey/mbNET.mini. allowing for RCE, file write and read and CSRF.

## Impact

Multiple vulnerabilities can lead to a total loss of confidentiality, integrity and availability.

See CVE entries for details.

## Affected Product(s)

| Model no. | Product name | Affected versions |
| --- | --- | --- |
|  | mbNET.mini | Firmware \<3.0.4 |
|  | mbNET/mbNET.rokey | Firmware \<9.0.0 |

## Vulnerabilities

[Expand / Collapse all](#)

### CVE-2026-60051 9.8

Published

12/03/2026 08:28

Severity

9.8 [CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H](https://nvd.nist.gov/vuln-metrics/cvss/v3-calculator?vector=AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H&version=3.1 "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H")

Weakness

Use of Weak Credentials [(CWE-1391)](https://cwe.mitre.org/data/definitions/1391.html "CWE-1391")

Summary

An unauthenticated remote attacker can use static login data for the devices MQTT service allowing changing arbitrary device configs. This can result in a total loss of confidentiality, integrity and availability.

References

### CVE-2026-60047 7.2

Published

12/03/2026 08:28

Severity

7.2 [CVSS:3.1/AV:N/AC:L/PR:H/UI:N/S:U/C:H/I:H/A:H](https://nvd.nist.gov/vuln-metrics/cvss/v3-calculator?vector=AV:N/AC:L/PR:H/UI:N/S:U/C:H/I:H/A:H&version=3.1 "CVSS:3.1/AV:N/AC:L/PR:H/UI:N/S:U/C:H/I:H/A:H")

Weakness

Improper Neutralization of Special Elements used in an OS Command ('OS Command Injection') [(CWE-78)](https://cwe.mitre.org/data/definitions/78.html "CWE-78")

Summary

A high privileged remote attacker can perform a code injection in the devices backend CTM proxy parameter leading to code execution. This can result in a total loss of confidentiality, integrity and availability.

References

### CVE-2026-60048 7.2

Published

12/03/2026 08:28

Severity

7.2 [CVSS:3.1/AV:N/AC:L/PR:H/UI:N/S:U/C:H/I:H/A:H](https://nvd.nist.gov/vuln-metrics/cvss/v3-calculator?vector=AV:N/AC:L/PR:H/UI:N/S:U/C:H/I:H/A:H&version=3.1 "CVSS:3.1/AV:N/AC:L/PR:H/UI:N/S:U/C:H/I:H/A:H")

Weakness

Improper Neutralization of Special Elements used in an OS Command ('OS Command Injection') [(CWE-78)](https://cwe.mitre.org/data/definitions/78.html "CWE-78")

Summary

A high privileged remote attacker, that got a shell on the mbCONNECT24/mymbCONNECT24 instance the device is connected to, can perform a code injection in the usboverip share functionality leading to code execution. This can result in a total loss of confidentiality, integrity and availability.

References

### CVE-2026-60049 6.5

Published

12/03/2026 08:28

Severity

6.5 [CVSS:3.1/AV:N/AC:L/PR:H/UI:N/S:U/C:N/I:H/A:H](https://nvd.nist.gov/vuln-metrics/cvss/v3-calculator?vector=AV:N/AC:L/PR:H/UI:N/S:U/C:N/I:H/A:H&version=3.1 "CVSS:3.1/AV:N/AC:L/PR:H/UI:N/S:U/C:N/I:H/A:H")

Weakness

Improper Limitation of a Pathname to a Restricted Directory ('Path Traversal') [(CWE-22)](https://cwe.mitre.org/data/definitions/22.html "CWE-22")

Summary

A high privileged remote attacker can perform path traversal attack on the devices backend OpenVPN key upload functionality leading to arbitrary file write. This can result in a total loss of integrity and availability.

References

### CVE-2026-60052 6.5

Published

12/03/2026 08:28

Severity

6.5 [CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:N/I:N/A:H](https://nvd.nist.gov/vuln-metrics/cvss/v3-calculator?vector=AV:N/AC:L/PR:N/UI:R/S:U/C:N/I:N/A:H&version=3.1 "CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:N/I:N/A:H")

Weakness

Cross-Site Request Forgery (CSRF) [(CWE-352)](https://cwe.mitre.org/data/definitions/352.html "CWE-352")

Summary

An unauthenticated remote attacker can perform a CSRF attack on a logged in user allowing them to reboot the device at will. This can result in a total loss of availability.

References

### CVE-2026-60050 4.9

Published

12/03/2026 08:28

Severity

4.9 [CVSS:3.1/AV:N/AC:L/PR:H/UI:N/S:U/C:H/I:N/A:N](https://nvd.nist.gov/vuln-metrics/cvss/v3-calculator?vector=AV:N/AC:L/PR:H/UI:N/S:U/C:H/I:N/A:N&version=3.1 "CVSS:3.1/AV:N/AC:L/PR:H/UI:N/S:U/C:H/I:N/A:N")

Weakness

Improper Restriction of Names for Files and Other Resources [(CWE-641)](https://cwe.mitre.org/data/definitions/641.html "CWE-641")

Summary

A high privileged remote attacker can read arbitrary files via an intended download function in the devices backend. This function is missing file whitelisting. This can result in a total loss of confidentiality.

References

## Remediation

Update:

- mbNET/mbNET.rokey: 8.4.5
- mbNET.mini: 3.0.4

## Acknowledgments

MB connect line GmbH thanks the following parties for their efforts:

- CERT@VDE for coordination (see [https://certvde.com](https://certvde.com/) )
- Moritz Abrell from SySS GmbH for reporting (see [https://www.syss.de](https://www.syss.de/) )

## Revision History

| Version | Date | Summary |
| --- | --- | --- |
| 1.0.0 | 12/03/2026 10:00 | Initial revision. |