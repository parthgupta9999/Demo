// app/routes/fetch-message.jsx
import { json } from "@remix-run/node";

export async function loader() {
  // Simulate fetching data from an external API or database
  const message = "This is a fetched message from the server.";
  return json({ message });
}
