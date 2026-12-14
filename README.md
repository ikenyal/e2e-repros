# e2e repros

Minimal, standalone reproductions for bugs in [e2e-inc/e2e](https://github.com/e2e-inc/e2e).
Each folder contains its own dependencies, test, and instructions.

| Reproduction | Problem |
| --- | --- |
| [adopted-native-checked](adopted-native-checked) | A checked checkbox or radio adopted from another document loses its checked state; a negative assertion falsely passes. |
| [loop-guard-new-episode](loop-guard-new-episode) | A later repeat or short cycle with different inputs receives no new loop warning. |

See each reproduction's README for expected failures and verified versions.
