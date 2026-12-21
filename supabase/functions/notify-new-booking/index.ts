import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character] ?? character);
}

function formatTime(value: string) {
  const [hour, minute] = value.slice(0, 5).split(":").map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "am" : "pm"}`;
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const webhookSecret = Deno.env.get("BOOKING_WEBHOOK_SECRET");
  if (!webhookSecret) {
    console.error("Booking notification webhook secret is not configured.");
    return json({ error: "Booking notification is not configured." }, 503);
  }
  if (request.headers.get("x-booking-webhook-secret") !== webhookSecret) {
    return json({ error: "Unauthorized webhook." }, 401);
  }

  let event: { type?: string; schema?: string; table?: string; record?: { id?: string; status?: string } };
  try {
    event = await request.json();
  } catch {
    return json({ error: "Invalid webhook payload." }, 400);
  }
  if (event.type !== "INSERT" || event.schema !== "public" || event.table !== "bookings" || !event.record?.id) {
    return json({ ignored: true });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const resendApiKey = Deno.env.get("RESEND_API_KEY");
  const fromEmail = Deno.env.get("RESEND_FROM_EMAIL");
  const ownerEmail = Deno.env.get("OWNER_NOTIFICATION_EMAIL");
  if (!supabaseUrl || !serviceKey || !resendApiKey || !fromEmail || !ownerEmail) {
    console.error("Owner booking email function is missing required configuration.");
    return json({ error: "Owner booking email is not configured." }, 503);
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: booking, error } = await supabase
    .from("bookings")
    .select("id,status,hairstyle_name,price_aud,booking_date,booking_time,created_at,customers(name,phone,email)")
    .eq("id", event.record.id)
    .maybeSingle();
  if (error || !booking) {
    console.error("Could not load booking for owner notification.");
    return json({ error: "Booking details could not be loaded." }, 500);
  }

  // Database imports can also insert bookings. Only notify for fresh requests.
  const createdAt = Date.parse(booking.created_at);
  if (booking.status !== "requested" || !Number.isFinite(createdAt) || Date.now() - createdAt > 5 * 60 * 1000) {
    return json({ ignored: true });
  }

  const customer = Array.isArray(booking.customers) ? booking.customers[0] : booking.customers;
  const name = typeof customer?.name === "string" && customer.name.trim() ? customer.name.trim() : "Client";
  const phone = typeof customer?.phone === "string" ? customer.phone : "Not provided";
  const email = typeof customer?.email === "string" && customer.email.trim() ? customer.email.trim() : "Not provided";
  const date = booking.booking_date;
  const time = formatTime(booking.booking_time);
  const price = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 }).format(Number(booking.price_aud));
  const text = `A new booking request was received.\n\nClient: ${name}\nPhone: ${phone}\nEmail: ${email}\nStyle: ${booking.hairstyle_name}\nPrice: ${price}\nDate: ${date}\nTime: ${time}\nStatus: Requested\n\nOpen the private Hair by Sarah dashboard to review the request.`;
  const html = `<p>A new booking request was received.</p><p><strong>Client:</strong> ${escapeHtml(name)}<br><strong>Phone:</strong> ${escapeHtml(phone)}<br><strong>Email:</strong> ${escapeHtml(email)}<br><strong>Style:</strong> ${escapeHtml(booking.hairstyle_name)}<br><strong>Price:</strong> ${escapeHtml(price)}<br><strong>Date:</strong> ${escapeHtml(date)}<br><strong>Time:</strong> ${escapeHtml(time)}<br><strong>Status:</strong> Requested</p><p>Open the private Hair by Sarah dashboard to review the request.</p>`;

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `new-booking/${booking.id}`,
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [ownerEmail],
      subject: "New Hair by Sarah booking request",
      text,
      html,
    }),
  });
  if (!response.ok) {
    console.error("Resend rejected an owner booking notice with status", response.status);
    return json({ error: "Owner booking email could not be sent." }, 502);
  }
  return json({ sent: true });
});
