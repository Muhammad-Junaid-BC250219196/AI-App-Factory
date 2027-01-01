set -eu
dest="$1/resources/app"
mkdir -p "$dest"
cp desktop/main.cjs desktop/package.json "$dest/"
cp -r dist/mobile "$dest/"
node --input-type=module -e "import {collection} from './core/pocket/list.js';console.log(JSON.stringify(collection))" >"$dest/apps.json"
sed -i 's/if(location.pathname.startsWith("\/mobile\/")/if(false/;s/if ($/if (/' "$dest"/mobile/*/index.html
sed -i 's/"serviceWorker" in navigator/false/' "$dest"/mobile/*/index.html
