export default function handler(_request, response) {
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({
    supabaseUrl: process.env.SUPABASE_URL || "",
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY || "",
    error: "NEXORA is not connected yet. Add SUPABASE_URL and SUPABASE_ANON_KEY in your hosting environment."
  });
}
