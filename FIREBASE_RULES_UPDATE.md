# Firebase Security Rules Update

Based on the console errors you encountered, the application is requesting data from a few Firestore collections and Firebase Storage paths that are currently missing from your rules. When Firebase encounters a path without explicit rules, it defaults to denying access (returning a 403 error).

Here are the updated rules you need to deploy to Firebase.

## 1. Firestore Rules (`firestore.rules`)

The updated rules below include the missing `comparison_analyses` and `icon_mappings` collections.

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // --- Helper Functions ---
    
    function isSignedIn() {
      return request.auth != null;
    }
    
    function getUserData() {
      return get(/databases/$(database)/documents/users/$(request.auth.uid)).data;
    }
    
    function isSuperAdmin() {
      return isSignedIn() && 
             getUserData().get('accessLevel', '') == 'super-admin';
    }
    
    function isAdmin() {
      let level = getUserData().get('accessLevel', '');
      return isSignedIn() && 
             (level == 'all' || level == 'super-admin');
    }
    
    function hasProjectAccess(projectId) {
      let data = getUserData();
      let level = data.get('accessLevel', '');
      return level == 'all' || 
             level == 'super-admin' || 
             (data.get('accessLevel', []) is list && projectId in data.accessLevel);
    }

    // --- Collection Rules ---

    // History Logs: Complete audit trail of workspace changes
    // Accessible by Admins and Super Admins per workflow requirements
    match /history_logs/{logId} {
      allow read: if isAdmin();
      allow create: if isSignedIn();
    }

    // Activity Logs: System-wide interaction records
    // Restricted to Super Admin tier for system oversight
    match /activity_logs/{logId} {
      allow read: if isSuperAdmin();
      allow create: if isSignedIn();
    }

    // Workspace Settings: Shared state for the Comparison Table
    match /workspace_settings/{document} {
      allow read, write: if isSignedIn();
    }

    // Global Canonical Index (Standardized Benchmarks)
    match /canonical_index/{keyId} {
      allow read: if isSignedIn();
      allow write: if isAdmin();
    }

    // Users: Owner logic and admin management
    match /users/{userId} {
      allow read, update, delete: if isSignedIn() && (request.auth.uid == userId || isAdmin());
      allow create: if isSignedIn() && request.auth.uid == userId;
    }

    // Projects: Strict ownership and access list control
    match /projects/{projectId} {
      allow create: if isSignedIn();
      
      allow read: if isSignedIn() && (
        resource.data.ownerId == request.auth.uid || 
        hasProjectAccess(projectId)
      );
      
      allow update: if isSignedIn() && (
        resource.data.ownerId == request.auth.uid || 
        isAdmin() ||
        (
          hasProjectAccess(projectId) && 
          request.resource.data.diff(resource.data).affectedKeys().hasOnly([
            'responsesUrl', 'responsesSize', 'lastSyncedAt', 'updatedAt', 'syncLockedAt', 'metrics'
          ])
        )
      );

      allow delete: if isSignedIn() && (
        resource.data.ownerId == request.auth.uid || 
        isAdmin()
      );

      // Sub-collection: Text Analysis
      match /text_analysis/{questionId} {
        allow read, write: if isSignedIn() && (
          get(/databases/$(database)/documents/projects/$(projectId)).data.ownerId == request.auth.uid ||
          hasProjectAccess(projectId)
        );
      }
    }

    // Global ZipCodeData: Shared Knowledge Base
    match /ZipCodeData/{zipId} {
      allow read: if isSignedIn();
      allow write: if isSignedIn();
    }
    
    // Comparison Projects: Shared Comparison Blueprints
    match /comparison_projects/{projectId} {
      allow read, list: if isSignedIn();
      allow create: if isSignedIn() && (isAdmin() || request.resource.data.ownerId == request.auth.uid);
      allow update, delete: if isSignedIn() && (isAdmin() || resource.data.ownerId == request.auth.uid);
    }

    // --- NEW MISSING ROLES ADDED BELOW --- 

    // Comparison Analyses: Caches for AI deep dives
    match /comparison_analyses/{analysisId} {
      allow read, write: if isSignedIn();
    }

    // Icon Mappings: Global layout settings
    match /icon_mappings/{mappingId} {
      allow read: if isSignedIn();
      allow write: if isAdmin();
    }
  }
}
```

## 2. Firebase Storage Rules (`storage.rules`)

You also have a `403` error coming from Firebase Storage (`comparison_caches/D3yG...json`). Ensure your storage rules in the Firebase Console accommodate these paths:

```javascript
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    
    function isSignedIn() {
      return request.auth != null;
    }

    // Allow users to upload and read project CSVs
    match /project_CSVs/{projectId}/{allPaths=**} {
      allow read, write: if isSignedIn();
    }

    // Allow user to upload and view custom project logos
    match /project_assets/{projectId}/{allPaths=**} {
      allow read, write: if isSignedIn();
    }

    // Allow access to the comparison caches (fixes the 403 error)
    match /comparison_caches/{allPaths=**} {
      allow read, write: if isSignedIn();
    }

    // Read access to globally shared assets or defaults
    match /{allPaths=**} {
      allow read: if isSignedIn();
    }
  }
}
```

## How to Apply:
1. Go to the **[Firebase Console](https://console.firebase.google.com/)**.
2. Select your `eventcore-intelligence-hub` project.
3. For Firestore: Go to **Firestore Database -> Rules**, paste the first block, and click **Publish**.
4. For Storage: Go to **Storage -> Rules**, paste the second block, and click **Publish**.
