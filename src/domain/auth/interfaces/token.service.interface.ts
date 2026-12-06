export interface ITokenPayload {
  sub: string;
}

export interface ITokenService {
  sign(payload: ITokenPayload): Promise<string>;
  readonly expiresInSeconds: number;
}
