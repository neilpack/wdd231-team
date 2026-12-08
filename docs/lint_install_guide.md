Open a terminal and install the vp CLI (which also manages Node.js automatically):

macOS / Linux:

Bash
curl -fsSL https://vite.plus | bash
Windows (PowerShell):

PowerShell
irm https://vite.plus/ps1 | iex
Close and reopen your terminal, then verify the install:

Bash
vp help

Then in the root of the project you can run:
vp lint