// The version Settings shows next to the extension downloads.
import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "./auth";
import { getExtensionRelease } from "./extension-release.server";

export const getExtensionVersion = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.handler(async () => (await getExtensionRelease()).version);
