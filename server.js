// Combined server to serve static site + Mercado Pago and Stripe endpoints
// Usage: set MP_ACCESS_TOKEN and STRIPE_SECRET_KEY in .env then: npm start
const express = require('express');
const mercadopago = require('mercadopago');
const Stripe = require('stripe');
const path = require('path');
require('dotenv').config();

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// configure SDKs if keys present
if (process.env.MP_ACCESS_TOKEN) {
  mercadopago.configure({ access_token: process.env.MP_ACCESS_TOKEN });
  console.log('Mercado Pago configured');
} else {
  console.log('MP_ACCESS_TOKEN not set — Mercado Pago endpoints will return an error if called.');
}
let stripe = null;
if (process.env.STRIPE_SECRET_KEY) {
  stripe = Stripe(process.env.STRIPE_SECRET_KEY);
  console.log('Stripe configured');
} else {
  console.log('STRIPE_SECRET_KEY not set — Stripe endpoints will return an error if called.');
}

// Create Mercado Pago preference (Checkout Pro)
app.post('/create_preference', async (req, res) => {
  try {
    if (!process.env.MP_ACCESS_TOKEN) return res.status(500).json({ error: 'MP_ACCESS_TOKEN not configured' });
    const { items, back_urls } = req.body;
    const preference = {
      items: items || [],
      back_urls: back_urls || { success: '/', failure: '/', pending: '/' },
      auto_return: 'approved'
    };
    const response = await mercadopago.preferences.create(preference);
    return res.json({ preference: response.body });
  } catch (err) {
    console.error('MP error', err);
    return res.status(500).json({ error: err.toString() });
  }
});

// Create Stripe Checkout Session
app.post('/create-checkout-session', async (req, res) => {
  try {
    if (!stripe) return res.status(500).json({ error: 'STRIPE_SECRET_KEY not configured' });
    const { items } = req.body;
    const line_items = (items || []).map(i => ({
      price_data: {
        currency: 'brl',
        product_data: { name: i.name || i.title || 'Produto' },
        unit_amount: Math.round((i.amount || i.unit_price || 0) * 100)
      },
      quantity: i.quantity || 1
    }));
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items,
      mode: 'payment',
      success_url: (req.body.success_url || '/') + '?session_id={CHECKOUT_SESSION_ID}',
      cancel_url: (req.body.cancel_url || '/')
    });
    res.json({ url: session.url });
  } catch (err) {
    console.error('Stripe error', err);
    res.status(500).json({ error: err.message });
  }
});

// fallback to index.html for SPA routes
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Server running on port', PORT));
