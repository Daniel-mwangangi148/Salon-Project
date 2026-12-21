import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function formatTime(value: string) {
  const [hour, minute] = value.slice(0, 5).split(":").map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "am" : "pm"}`;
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

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const authorization = request.headers.get("Authorization");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const resendApiKey = Deno.env.get("RESEND_API_KEY");
  const fromEmail = Deno.env.get("RESEND_FROM_EMAIL");
  if (!authorization?.startsWith("Bearer ")) return json({ error: "Owner sign-in is required." }, 401);
  if (!supabaseUrl || !supabaseKey || !resendApiKey || !fromEmail) {
    console.error("Cancellation email function is missing required configuration.");
    return json({ error: "Cancellation email is not configured." }, 503);
  }

  const supabase = createClient(supabaseUrl, supabaseKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) return json({ error: "Owner sign-in could not be verified." }, 401);

  const { data: owner, error: ownerError } = await supabase
    .from("owner_profiles")
    .select("user_id")
    .eq("user_id", userData.user.id)
    .maybeSingle();
  if (ownerError || !owner) return json({ error: "Only the salon owner can send cancellation notices." }, 403);

  let bookingId = "";
  try {
    const body = await request.json();
    bookingId = typeof body?.bookingId === "string" ? body.bookingId : "";
  } catch {
    return json({ error: "A booking reference is required." }, 400);
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(bookingId)) {
    return json({ error: "The booking reference is invalid." }, 400);
  }

  const { data: booking, error: bookingError } = await supabase
    .from("bookings")
    .select("id,status,hairstyle_name,booking_date,booking_time,customers(name,email)")
    .eq("id", bookingId)
    .maybeSingle();
  if (bookingError || !booking) return json({ error: "The booking could not be found." }, 404);
  if (booking.status !== "cancelled") return json({ error: "Only cancelled bookings can send this notice." }, 409);

  const customer = Array.isArray(booking.customers) ? booking.customers[0] : booking.customers;
  const email = typeof customer?.email === "string" ? customer.email.trim() : "";
  if (!email) return json({ sent: false, reason: "missing_email" });

  const customerName = typeof customer?.name === "string" && customer.name.trim() ? customer.name.trim() : "there";
  const time = formatTime(booking.booking_time);
  const date = booking.booking_date;
  const text = `Hi ${customerName},\n\nYour Hair by Sarah appointment has been cancelled.\n\nStyle: ${booking.hairstyle_name}\nDate: ${date}\nTime: ${time}\n\nPlease call 0413 325 647 if you would like to discuss the change or make another booking.\n\nHair by Sarah`;
  const html = `<p>Hi ${escapeHtml(customerName)},</p><p>Your Hair by Sarah appointment has been cancelled.</p><p><strong>Style:</strong> ${escapeHtml(booking.hairstyle_name)}<br><strong>Date:</strong> ${escapeHtml(date)}<br><strong>Time:</strong> ${escapeHtml(time)}</p><p>Please call <a href="tel:0413325647">0413 325 647</a> if you would like to discuss the change or make another booking.</p><p>Hair by Sarah</p>`;

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${resendApiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: fromEmail,
      to: [email],
      subject: "Update to your Hair by Sarah appointment",
      text,
      html,
    }),
  });
  if (!response.ok) {
    console.error("Resend rejected a cancellation notice with status", response.status);
    return json({ sent: false, reason: "send_failed" }, 502);
  }
  return json({ sent: true });
});
