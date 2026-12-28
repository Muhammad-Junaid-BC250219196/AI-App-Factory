# AI App Factory · portable edition

Run `npm ci` and `npm run portable` with Node 24. The single output to copy is `dist/AI-App-Factory-Offline.html`. This step is optional and separate from the Vercel build. It embeds the browser client, approved generators, application source templates, fonts and Three.js. It supplies no credentials. It does not require a Vercel account.

Open the HTML in a modern browser that permits local scripts and storage. If the browser restricts local files, put **only this HTML file** in a new folder, run `python3 -m http.server 8080 --bind 127.0.0.1` there and visit http://127.0.0.1:8080/AI-App-Factory-Offline.html. Avoid serving your home directory or private files. Use the same browser, file location or URL to reopen projects. Private browsing, site data deletion or moving the file can remove access to local history.

Choose Templates, select a project, review the prompt and click the arrow. Try Sales CRM, a business site, store, mobile journal or 3D racing. Use Code for file edits and Save version before exporting. The exported ZIP holds a separate app. Extract in a dedicated development folder and review its README. Save a ZIP before closing or changing devices. Storage is local to this browser and does not sync.

The portable edition has no cloud account, remote model or live backend. It runs the same reviewed preview scripts and local generation paths as guest mode. Authentication, contact submission, paid models, order persistence and other server operations require the corresponding exported app's independent service. Arbitrary code and native builds cannot execute inside the preview. Do not put secrets into prompts, edited source files or browser storage.

The package was exercised through a loopback server serving only the single HTML file. The test browser's local-file navigation policy prevented direct file URL verification. Both Chromium test suites use a separate temporary profile. The checks include six studio previews, CRM editing, version history, adding to a cart, persistence across reload and ZIP export.
