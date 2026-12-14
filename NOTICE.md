# Notices

Shortlist Desktop is derived from [Job Search Skill](https://github.com/xrlSeanGarlic/find_your_dream_job-US), including the browser interface, database export and board adapters. See LICENSE for original MIT attribution. This version adds a local desktop server, packaged runtime, SQLite workspace and opt-in review.

The Windows binary distribution includes a subset of the official CPython Windows runtime, its standard library and supporting libraries. See runtime/LICENSE.txt for Python and incorporated component licenses. The build copies unmodified runtime components, compresses library sources, omits unused modules and unrelated third-party packages, and supplies a private module search path.

OpenSSL is distributed under Apache License 2.0, included in the Python license file. Copyright by the OpenSSL Project Authors. SQLite is in the public domain. Codex and Claude are separate third-party products and are not bundled. No affiliation or endorsement is implied.

The Windows package includes [pypdf](https://pypi.org/project/pypdf/) 7.4.0. Its license accompanies the distribution in the pypdf dist-info licenses folder under runtime. Codex CLI and Playwright are also used in isolated CI tests and are not distributed with the application.
