# AQYAN Shoe

Footwear storefront for Kotli, Azad Kashmir. Includes 27 illustrative styles, a five-shoe carousel, live colour previews, search suggestions, checkout, a contact form, and an owner inbox.

## Run locally

Use Node.js 24 with `npm run dev`. Local preview uses ephemeral SQLite. Build the deployment with `npm run build`. The Worker entry point is `dist/server/index.js`; Sites provisions the `DB` binding from the hosting manifest and applies the SQL in `drizzle/`.

## Update the store

- Set the brand's official Instagram, Facebook, TikTok and WhatsApp details in `storefront/config.js`. The address link currently points to Kotli.
- Replace sample product names, prices, pictures, colours and EU size availability in `storefront/catalogue.js` before turning off `previewCatalogue`. The product photos are generated placeholders. Live colour preview uses cyan-teal material in the sample base images. For confirmed product imagery, supply the appropriate photos and update the image renderer for real variant photos.
- The lifestyle image is [stock photography by Jens Mahnke on Pexels](https://www.pexels.com/photo/person-in-black-sneakers-walking-on-street-1153838/).
- The owner can sign in to `/store-admin` to review stored orders and messages. Set `AQYAN_OWNER_EMAIL` as a hosted secret for the owner’s authorized account. The store inbox uses platform-injected identity.

## Checkout

The preview accepts pickup requests and saves them for store review. The displayed catalogue is illustrative. Cash on delivery stays off until the shop confirms its delivery terms.

Online card payments run through Stripe-hosted Checkout. After confirming real stock and pricing, set `previewCatalogue` to false and add the runtime secrets `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`. Register `/api/stripe-webhook` in the merchant’s Stripe account for `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Use test-mode keys to validate the hosted flow before activating live payments. Online payment becomes available for pickup orders when the real catalogue and both secrets are configured. The worker uses server-side PKR prices and marks payment confirmed only after an authenticated payment event.
