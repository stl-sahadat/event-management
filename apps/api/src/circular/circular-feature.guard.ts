import {
  Injectable,
  CanActivate,
  ExecutionContext,
  NotFoundException,
} from "@nestjs/common";

export function isDistrictCircularsEnabled(): boolean {
  return process.env.ENABLE_DISTRICT_CIRCULARS === "true";
}

@Injectable()
export class CircularFeatureGuard implements CanActivate {
  canActivate(_context: ExecutionContext): boolean {
    if (!isDistrictCircularsEnabled()) {
      throw new NotFoundException("Not Found");
    }
    return true;
  }
}
