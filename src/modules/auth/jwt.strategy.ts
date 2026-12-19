import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import {
  AUTH_EVENTS,
  type UserAccessChangedEvent,
} from '../../common/events/auth-events';
import { UsersService } from '../users/users.service';
import { Role } from '../../common/enums/enums';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-request.interface';

interface CachedUser {
  user_id: number;
  email: string;
  role: Role;
  expiresAt: number;
}

const CACHE_TTL_MS = 30000;

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  private readonly cache = new Map<number, CachedUser>();

  constructor(
    config: ConfigService,
    private readonly usersService: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  /** Deactivation or a role change must apply to tokens already in use. */
  @OnEvent(AUTH_EVENTS.USER_ACCESS_CHANGED)
  evict(event: UserAccessChangedEvent): void {
    this.cache.delete(event.userId);
  }

  async validate(payload: {
    sub: number;
    email: string;
    role: Role;
  }): Promise<AuthenticatedUser> {
    const now = Date.now();
    const cached = this.cache.get(payload.sub);

    if (cached && cached.expiresAt > now) {
      return {
        user_id: cached.user_id,
        email: cached.email,
        role: cached.role,
      };
    }

    // findById throws NotFoundException for a missing user; a valid token for
    // an account that no longer exists is an authentication failure (401).
    const user = await this.usersService
      .findById(payload.sub)
      .catch((error: unknown) => {
        if (error instanceof NotFoundException) return null;
        throw error;
      });
    if (!user || !user.status) {
      this.cache.delete(payload.sub);
      throw new UnauthorizedException('Account is inactive or does not exist');
    }

    this.cache.set(payload.sub, {
      user_id: user.user_id,
      email: user.email,
      role: user.role,
      expiresAt: now + CACHE_TTL_MS,
    });

    return { user_id: user.user_id, email: user.email, role: user.role };
  }
}
