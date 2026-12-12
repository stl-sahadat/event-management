// Module: Public Route Decorator
// Purpose: Explicitly mark controller classes or handler methods as intentionally public (no auth required)

import { SetMetadata } from "@nestjs/common";

export const IS_PUBLIC_KEY = "isPublic";
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
