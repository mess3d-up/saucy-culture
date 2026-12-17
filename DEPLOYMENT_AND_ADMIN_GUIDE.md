# Saucy Culture store handbook

## Open the private dashboard

Bookmark [Store admin](https://www.saucyculture.in/admin). Sign in as **owner** with the private store password. Approved staff use their individual email and password. The public shop has no staff link. Knowing this address grants no store access.

Use a password manager and a unique randomly generated password. When you finish, sign out. The dashboard checks access when the tab regains focus, periodically and on each admin request. The browser signs out after 30 minutes of inactivity. Sign in again after eight hours. Unpublished changes are kept in memory and can be lost on a refresh, exit or session timeout.

## Change the homepage

1. Open **Storefront & Team**. In **Banners**, select the thumbnail for Main drop, Hoodies or Tees. Choose a catalog image, a shoot photo or an original. You can also upload a JPEG, PNG or WebP up to 15 MB. Write a short image description for screen readers and check the crop, headline and subtitle in the preview.
2. **Main drop** always appears. Hoodies and Tees have their own visibility switches and depend on the corresponding category being available. Keep the photograph and copy aligned with each category.
3. In **Shop the look**, select one of eight looks, change its caption and location and choose up to four products. Use **Move earlier** or **Move later** to change its position. Unlink items marked unavailable. Check the final order across all thumbnails.
4. Review shipping charges, free shipping threshold, offer code and discount, announcement and support contacts. The maintenance switch pauses the storefront and new orders. Checkout accepts cash on delivery only.
5. Select **Publish storefront** to save this group of changes. **Discard changes** returns to the last loaded settings. If another person has saved a newer version, copy your draft text, refresh and reapply changes to the new version. After publishing, reload the storefront and check the mobile crop and product links.

**Upload only approved public photos.** Uploading creates a public asset immediately. Discarding a draft or removing a thumbnail does not erase the stored file. Avoid personal documents, private images and customer information. Transparent areas are rendered on white. The editor resizes photos to a maximum edge of 1,920 pixels and a maximum stored JPEG size of 1 MiB.

## Manage products and orders

- **Products & Stock** handles names, product information, collections, categories, prices, comparison prices, badges, featured status, main photo, up to eight gallery photos and inventory for S through XXL. Changes publish when you save the product. Renaming a product preserves its existing address. If inventory changed while you were editing, reload and reopen the item to use the latest stock count.
- Clear **Live in Storefront** to temporarily hide an item. This keeps the record available for later use. Deleting a product removes it from the catalog. Review the affected looks first. Restocking a size may send alerts to subscribers when push is configured.
- **Orders** contains COD confirmation, dispatch and tracking, delivery and cancellations. Check the order and customer details before acting. Unconfirmed inventory reservations have a 72-hour expiry. Restrict downloaded CSV files to people who need them for fulfillment.
- **Our Circle VIP** and **Leads & Push** contain customer contact information. Use customer data only for the purpose customers approved. Check the intended audience before sending any notification.

## Team and activity history

Only the existing store owner can grant or remove team access in **Storefront & Team**. Confirm the exact staff email with its owner first. A staff admin can edit merchandise and storefront settings, manage orders, view customer details, access exports and manage campaigns. There is no photo-only staff role. Remove access when a team member leaves. Access is checked on the next request. Previously downloaded files remain outside the store.

**Audit Log** shows recorded actions, actor, time and affected records. A SHA-256 hash chain helps detect inconsistencies in retained entries. Investigate gaps or verification errors before pruning records. Only the owner can prune or clear audit history. Keep independent backups for recovery.

## Deployment and maintenance

- GitHub changes to the production branch deploy through Vercel. Run `npm test` and `npm run build` and inspect the preview before merging. Test an existing product URL, a bag total and the signed-out admin page. Use a separate staging database for write tests. A preview can share production data.
- React and Vite serve the UI. `api/index.ts` routes to the Express app. Preserve the Vercel rewrites for `/admin`, `/api/*`, `/media/:file`, product pages, robots and the sitemap. Check `/api/health` for availability. It deliberately omits infrastructure details.
- PostgreSQL requires `DATABASE_URL` on Vercel. Certificate verification is enabled. If the provider uses a private trust root, set its verified PEM certificate in `DATABASE_CA_CERT` on the server. Never commit connection strings or private keys. The server creates missing tables during initialization. Review migrations against a backup before using Drizzle deployment tools. Include `sc_home_content` and `sc_store_photos` in backups. A Vercel rollback changes code only.
- Without Cloudinary, uploads use PostgreSQL and immutable, content-addressed `/media/` URLs. Monitor database size and egress as the photo collection grows. For optional Cloudinary uploads, configure `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` in Vercel. Keep existing media available after a storage change. Preserve `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` for optional Web Push.
- Before deployment, set **ADMIN_PASSWORD** in Vercel as a sensitive Production variable. Generate a unique password of 24 or more random characters, up to 256. Never put passwords in client variables, commits, tickets or chat. Missing or short credentials disable access.
- Optional staff access requires both an approved roster entry and a separate unique password in **ADMIN_STAFF_PASSWORDS**, a sensitive server-only JSON object keyed by lowercase staff email. Remove both when revoking access. Never share the owner password.
- To reset a password, replace the corresponding sensitive variable and redeploy. Only use separate test credentials in isolated staging. Keep old deployment URLs protected.
