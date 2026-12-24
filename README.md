# Marriage biodata website

A static website with an admin page. No build step.

## Admin page and backend

The details are stored in Firebase (free Spark plan). Change them on
`admin.html` after signing in. The biodata page shows what is saved there.

### Set up Firebase once

1. At <https://console.firebase.google.com>, create a project.
2. **Authentication**: get started, turn on **Email/Password**, then add one user
   (your email and a strong password). Copy that user's **User UID**.
3. **Firestore Database**: create it in production mode. Open **Rules**, paste
   the rules below with your UID, and publish.
4. **Project settings > General > Your apps**: add a **Web** app and copy
   `apiKey` and `projectId` into `config.js`.

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /biodata/main {
      allow get: if true;
      allow create, update: if request.auth != null
        && request.auth.uid == "PASTE_YOUR_USER_UID";
    }
  }
}
```

The rules let anyone read the biodata and only your account change it. Keep the
UID line: without it, other people could create accounts and edit your details.

## Publish with GitHub Pages

1. Go to **Settings > Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Select `main` and `/ (root)`, then **Save**.

On a free GitHub account, Pages needs the repository to be public. Anyone with
the website's address can read the biodata, so leave out the home address and
anything else you would not want strangers to see.

Fonts: Lora and Mukta, under the licences in `fonts/`.
