# Local test checklist

- Install dependencies in both folders; initialize twice (no duplicate demo records).
- GET /api/health returns status ok and database connected.
- Register buyer and farmer; duplicate email is rejected. Try invalid and valid login.
- Refresh dashboard; sign out; attempt protected access without token.
- Farmer: create listing, edit, archive; admin approve; buyer sees approved active listings only.
- Buyer: search/filter/sort, save wishlist, add/remove cart, place COD order. Verify stock decreases and order appears after refresh.
- Farmer: accept, dispatch, deliver; buyer sees status. Cancel a pending order and verify stock restored once.
- Admin: approve/reject products, activate/deactivate users. Verify non-admin API requests are rejected.
- Check mobile layout and browser console. Run `npm run build` in frontend.
- Postman: GET health, POST login with JSON email/password, set Bearer token in Authorization for GET /auth/me, then try role-restricted endpoints.
