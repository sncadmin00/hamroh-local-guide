import { createFileRoute } from "@tanstack/react-router";

// Drawn by the parent route, messages.tsx.
export const Route = createFileRoute("/messages/$bookingId")({ component: () => null });
