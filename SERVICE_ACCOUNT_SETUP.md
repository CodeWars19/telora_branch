# Setting Up Google Cloud Service Account

This guide explains how to set up a Service Account Key for Google Cloud Speech-to-Text API.

## Why Service Account Key?

Service Account Keys (JSON files) are the **recommended** method for server-side authentication with Google Cloud APIs because:
- ✅ More secure than API keys
- ✅ Better access control and permissions
- ✅ Can be restricted to specific APIs
- ✅ Required for production use
- ✅ Works with Google Cloud client libraries

## Step 1: Create a Service Account

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Select your project (or create a new one)
3. Navigate to **IAM & Admin** → **Service Accounts**
4. Click **Create Service Account**

## Step 2: Configure Service Account

1. **Service account name**: Enter a name (e.g., `speech-to-text-service`)
2. **Service account ID**: Auto-generated (you can change it)
3. **Description**: Optional (e.g., "Service account for Speech-to-Text API")
4. Click **Create and Continue**

## Step 3: Grant Permissions

1. **Grant this service account access to project**:
   - Select role: **Cloud Speech Client** (or search for "Speech")
   - This gives the service account permission to use Speech-to-Text API
2. Click **Continue**

## Step 4: Create and Download Key

1. Click **Done** (you can skip the optional step)
2. Find your service account in the list
3. Click on the service account email
4. Go to the **Keys** tab
5. Click **Add Key** → **Create new key**
6. Select **JSON** format
7. Click **Create**
8. The JSON file will download automatically

## Step 5: Save the Key File

1. **Save the downloaded JSON file** to your project directory:
   ```bash
   # Move it to your project root and rename it
   mv ~/Downloads/your-project-xxxxx-xxxxx.json translation-app/google-credentials.json
   ```

2. **⚠️ CRITICAL: Add it to `.gitignore` immediately!**
   
   The file `google-credentials.json` is already in `.gitignore`, but verify it's there:
   ```bash
   grep "google-credentials.json" .gitignore
   ```
   
   **NEVER commit this file to GitHub or share it publicly!** It gives full access to your Google Cloud account resources.

## Step 6: Verify Setup

### Option A: Use the default filename (easiest)

If you named the file `google-credentials.json` and placed it in the project root, the server will find it automatically.

### Option B: Use environment variable (optional)

If you want to use a different filename or location:
```bash
export GOOGLE_APPLICATION_CREDENTIALS=/path/to/your/google-credentials.json
```

**On Mac/Linux:**
```bash
export GOOGLE_APPLICATION_CREDENTIALS="/Users/jeremoo/telora/translation-app/service-account-key.json"
```

**On Windows (PowerShell):**
```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS="C:\path\to\service-account-key.json"
```

## Step 7: Verify Setup

1. **Verify the file is in .gitignore:**
   ```bash
   git check-ignore google-credentials.json
   ```
   Should output: `google-credentials.json` (meaning it's ignored)

2. **Start your server:**
   ```bash
   npm run server
   ```

3. You should see:
   ```
   ✅ Using Service Account Key: google-credentials.json
   🔐 Auth: ✅ Service Account Key (google-credentials.json)
   ```

## Security Best Practices

### ✅ DO:
- Keep the JSON file secret (never commit to git)
- Verify `google-credentials.json` is in `.gitignore` (it should be already)
- Use environment variables in production
- Restrict service account permissions to only what's needed
- Rotate keys periodically
- Double-check before pushing to GitHub that the file isn't committed

### ❌ DON'T:
- **NEVER commit `google-credentials.json` to version control**
- **NEVER share the JSON file publicly** - it gives full access to your Google Cloud account
- Use the same key for multiple projects
- Give the service account more permissions than needed

## Alternative: Using API Key (Testing Only)

If you just want to test quickly, you can use an API key instead:

```bash
export GOOGLE_SPEECH_API_KEY=your_api_key_here
```

**Note:** This is less secure and not recommended for production. The server will warn you if you use this method.

## Troubleshooting

### "Error loading Service Account Key"

- Check that the file path is correct
- Verify the JSON file is valid (not corrupted)
- Make sure the file has read permissions

### "Permission denied" errors

- Make sure the service account has the **Cloud Speech Client** role
- Check that Speech-to-Text API is enabled in your project

### "API not enabled" errors

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Navigate to **APIs & Services** → **Library**
3. Search for "Cloud Speech-to-Text API"
4. Click **Enable**

## File Structure

Your project should look like:
```
translation-app/
├── server.js
├── google-credentials.json  ← Your service account key (gitignored - NEVER commit!)
├── .gitignore               ← Should include google-credentials.json
└── ...
```

**⚠️ IMPORTANT:** The `google-credentials.json` file is already in `.gitignore`. Always verify it's not being tracked by git:
```bash
git status
# Should NOT show google-credentials.json
```

## Production Deployment

For production, use environment variables or secret management:

### Heroku:
```bash
heroku config:set GOOGLE_APPLICATION_CREDENTIALS="$(cat service-account-key.json)"
```

### Railway/Render:
- Use their environment variable settings
- Paste the JSON content as an environment variable
- Or use their secret management features

### Docker:
```dockerfile
COPY service-account-key.json /app/
ENV GOOGLE_APPLICATION_CREDENTIALS=/app/service-account-key.json
```

## Next Steps

- [ ] Create service account in Google Cloud Console
- [ ] Download JSON key file
- [ ] Save as `google-credentials.json` in project root
- [ ] Verify it's in `.gitignore` (should be already)
- [ ] **Double-check it's not tracked by git:** `git status`
- [ ] Test server: `npm run server`
- [ ] Verify authentication is working

