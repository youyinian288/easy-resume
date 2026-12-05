import { createFileRoute } from "@tanstack/react-router";
import {
  handleDeepSeekPolishRequest,
  handleDeepSeekPolishStatus,
} from "@/lib/server/deepseek-polish";

export const Route = createFileRoute("/api/polish")({
  server: {
    handlers: {
      GET: () => handleDeepSeekPolishStatus(),
      POST: ({ request }) => handleDeepSeekPolishRequest(request),
    },
  },
});
