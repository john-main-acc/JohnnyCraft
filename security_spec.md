# JohnnyCraft Security Specification

## 1. Data Invariants
1. A public user profile (`/users/{uid}`) contains zero PII and can only be created or updated by its authenticated, email-verified owner (`request.auth.uid == uid`).
2. Private account email (`/users/{uid}/private/info`) is strictly isolated from public profiles and can only be read or written by its owner.
3. World rooms (`/worlds/{worldId}`) require a verified owner UID on creation; only the owner can rename, change settings, or delete a world room.
4. World blocks (`/worlds/{worldId}/blocks/{blockKey}`), signs (`/worlds/{worldId}/signs/{signKey}`), and player presence (`/worlds/{worldId}/players/{uid}`) cannot exist unless their parent world exists and is either public or owned by the caller.
5. Players can only write or delete their own presence document (`/worlds/{worldId}/players/{uid}` where `uid == request.auth.uid`).
6. Every block orientation `meta` is bounded to `0..5` (covering 6 slab orientations and 4 stair orientations), every sign contains exactly 4 strings of at most 18 characters, and every timestamp must equal `request.time`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Identity Spoofing (Profile)**: User A writes `/users/userB` with `{ uid: "userB", username: "Evil", avatarColor: "#ff0000" }` -> **DENIED**.
2. **PII Leak (Private Info)**: User A reads `/users/userB/private/info` -> **DENIED**.
3. **Ghost / Shadow Field (Profile)**: User A creates `/users/userA` with extra field `isAdmin: true` -> **DENIED** (`hasOnly` check).
4. **Unverified Email Write**: Token with `email_verified: false` writes `/worlds/w1` -> **DENIED**.
5. **Client Timestamp Forgery**: Creating a block with `updatedAt: 1700000000` instead of `request.time` -> **DENIED**.
6. **ID Poisoning**: Creating `/worlds/` with a 200-char ID or invalid symbols like `bad$id!` -> **DENIED** (`isValidId`).
7. **Orphaned Block Write**: Writing `/worlds/nonexistent/blocks/0_32_0` -> **DENIED** (`canAccessWorld` `exists()` check).
8. **Private World Hijack**: User B reads or writes blocks inside User A's private world (`isPublic: false`) -> **DENIED**.
9. **Presence Spoofing**: User A updates `/worlds/w1/players/userB` -> **DENIED**.
10. **Value Poisoning (Block Meta / Y)**: Writing block with `y: 999`, `meta: 42`, or `blockId: 99` -> **DENIED**.
11. **Sign Array Poisoning**: Writing sign with 5 lines, or a line of length 500 -> **DENIED** (`lines.size() == 4` and per-line `<= 18`).
12. **Owner Hijack (World Update)**: User B updates `/worlds/w1` or User A tries to reassign `ownerId` -> **DENIED**.

## 3. Manual Verification Checklist
- Verify `eslint` with `@firebase/eslint-plugin-security-rules` reports 0 errors on `DRAFT_firestore.rules` before finalizing `firestore.rules`.
- Confirm all 6 collections from `firebase-blueprint.json` have explicit match blocks and default-deny catch-all at the top.
