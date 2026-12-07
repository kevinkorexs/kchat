# KChat — GitHub + Firebase version

made by kevltn · TikTok: kevltn

KChat runs on **GitHub Pages** (free hosting) and uses **Firebase** (free database and logins from Google).

## Files

| File | What it is |
|---|---|
| `index.html` | The page |
| `style.css` | All the styling |
| `config.js` | **Your Firebase keys go here** (the only file you edit) |
| `fb.js` | Connects KChat to Firebase |
| `core.js`, `social.js`, `panel.js`, `chat.js`, `groups.js`, `boot.js` | The app |
| `firestore.rules` | Security rules you paste into Firebase |

## Part 1 — Firebase (about 10 minutes)

1. Go to **console.firebase.google.com** → **Create a project** → name it `kchat` → you can turn Google Analytics off → **Create**.
2. **Add a web app:** on the project home, click the **`</>`** (Web) icon → nickname `kchat` → **Register app**. You'll see a `firebaseConfig = { ... }` block. Copy those values into **`config.js`**.
3. **Turn on logins:** left menu **Build → Authentication → Get started** → **Sign-in method** → **Email/Password** → switch **Enable** on → **Save**.
4. **Create the database:** **Build → Firestore Database → Create database** → pick a location near you → **Start in production mode** → **Create**.
5. **Add the security rules:** in Firestore, open the **Rules** tab → delete everything → paste all of **`firestore.rules`** → **Publish**.
   - If your KChat username won't be `kevin`, change `'kevin'` in `isSiteAdmin()` in the rules **and** in `siteAdmins` in `config.js`.

## Part 2 — GitHub Pages (about 5 minutes)

1. Go to **github.com** → **New repository** → name it `kchat` → **Public** → **Create repository**.
2. Click **uploading an existing file** → drag in **all** the files from this folder → **Commit changes**.
3. Repo **Settings → Pages** → **Source: Deploy from a branch** → **Branch: main**, folder **/ (root)** → **Save**.
4. Wait a minute. Your site is at **`https://YOUR-GITHUB-NAME.github.io/kchat/`**.

## Part 3 — Let Firebase trust your site

Firebase → **Authentication → Settings → Authorized domains → Add domain** → type `YOUR-GITHUB-NAME.github.io` → **Add**.

## Done!

Open your site, tap **Create account**, and pick a username + 4-digit PIN. Send the link to friends — they just make an account. No Claude account needed.

## Good to know

- **Security:** Firebase checks every read and write on Google's servers using `firestore.rules`. You can only read chats you're in, only open files from chats you're in, and only change group settings your role allows. A few finer rules (which roles can post in a specific channel, slow mode, rank order between roles) are still checked only in the app.
- **The Claude bot is off** in this version. It needs a paid Claude API key and a server, which GitHub Pages can't provide.
- **Files:** up to 4 MB, stored in Firestore. The free plan has 1 GB of storage and 50,000 reads/day, plenty for a friend group.
- **Test Bot 🧪:** while you (kevin) have KChat open, a fake member called **testbot** is online. Add it as a friend or DM it, send files, or invite it to a group and write `@testbot`. It accepts, reads (blue ticks), types and replies. Turn it off in `config.js` (`testBot.on: false`).
- **Voice/video calls and voice recording** aren't included.
- **Updating:** change a file, upload it again on GitHub, and the site updates in about a minute.
- **`config.js` is public** — that's normal for Firebase web apps. Your security rules are what protect the data.
