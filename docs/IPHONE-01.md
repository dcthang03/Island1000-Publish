# IPHONE-01 — touch client
- iPhone UA: admit to the existing game/auth routes. iPad/Android and unknown-device policy unchanged.
- Touch HUD shares the PC gameplay, account, NPC, mailbox, Spirit, camera configuration and authorization logic; desktop classes remain scoped.
- Single touch drag: manual free pan during daytime if ICC Manual Camera Pan is enabled. Nighttime retains the existing lock and minimum 3. Login/Find use ICC presets.
- Pinch at a 1.22× threshold or use the zoom rail; no level 1 or 5. Map bounds are still enforced.
- Tap a completed house, character or registered public object: show the existing context actions as a labeled touch sheet. No action executes merely by opening the sheet. Vacant land and ground retain existing tap behavior. Cancel/drag cannot issue a tap.
- Compact HUD with safe-area insets, 44px touch targets, portrait/landscape layout. iPhone pixel scale capped at 1.5.
- ICC dayLock is overridden locally on iPhone only when Manual Camera Pan is enabled; no change to production ICC settings or existing desktop behavior.
- Tests: node --test tests/iphone-camera.test.mjs tests/device-access.test.mjs tests/camera-wheel.test.mjs tests/camera-login.test.mjs tests/night-camera.test.mjs tests/hud04.test.mjs tests/release.test.mjs tests/resident-spirit-token.test.mjs. Actual iPhone Safari and live room need verification before release.
