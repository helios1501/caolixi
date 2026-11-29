import { buildMongoUri, describeMongoTarget } from './mongo.config';

describe('mongo config', () => {
  it('uses a full connection string verbatim', () => {
    const uri = 'mongodb+srv://user:pass@cluster0.ab1cd.mongodb.net/tet2027?retryWrites=true&w=majority';
    expect(buildMongoUri({ MONGODB_URI: uri })).toBe(uri);
  });

  it('assembles a srv uri from discrete parts', () => {
    const uri = buildMongoUri({
      MONGODB_PROTOCOL: 'mongodb+srv',
      MONGODB_HOST: 'cluster0.ab1cd.mongodb.net',
      MONGODB_USERNAME: 'tetuser',
      MONGODB_PASSWORD: 'p@ss word',
      MONGODB_DATABASE: 'tet2027',
    });

    expect(uri).toBe(
      'mongodb+srv://tetuser:p%40ss%20word@cluster0.ab1cd.mongodb.net/tet2027?retryWrites=true&w=majority',
    );
  });

  it('encodes special characters in the credentials', () => {
    const uri = buildMongoUri({
      MONGODB_PROTOCOL: 'mongodb+srv',
      MONGODB_HOST: 'cluster0.ab1cd.mongodb.net',
      MONGODB_USERNAME: 'user/name',
      MONGODB_PASSWORD: 'a@b:c',
    });

    expect(uri).toContain('user%2Fname');
    expect(uri).toContain('a%40b%3Ac');
  });

  it('adds a port for the plain mongodb protocol only', () => {
    expect(
      buildMongoUri({
        MONGODB_PROTOCOL: 'mongodb',
        MONGODB_HOST: 'localhost',
        MONGODB_PORT: '27017',
        MONGODB_DATABASE: 'tet2027',
      }),
    ).toBe('mongodb://localhost:27017/tet2027');

    expect(
      buildMongoUri({
        MONGODB_PROTOCOL: 'mongodb+srv',
        MONGODB_HOST: 'localhost',
        MONGODB_PORT: '27017',
      }),
    ).toBe('mongodb+srv://localhost/tet2027?retryWrites=true&w=majority');
  });

  it('defaults the database name', () => {
    expect(
      buildMongoUri({ MONGODB_PROTOCOL: 'mongodb', MONGODB_HOST: 'localhost' }),
    ).toBe('mongodb://localhost/tet2027');
  });

  it('accepts a bare host in MONGODB_URI', () => {
    expect(
      buildMongoUri({ MONGODB_URI: 'cluster0.ab1cd.mongodb.net', MONGODB_PROTOCOL: 'mongodb+srv' }),
    ).toBe('mongodb+srv://cluster0.ab1cd.mongodb.net/tet2027?retryWrites=true&w=majority');
  });

  it('throws when nothing is configured', () => {
    expect(() => buildMongoUri({})).toThrow(/MONGODB_URI or MONGODB_HOST/);
  });

  it('throws when only one credential is present', () => {
    expect(() =>
      buildMongoUri({ MONGODB_HOST: 'localhost', MONGODB_USERNAME: 'user' }),
    ).toThrow(/both MONGODB_USERNAME and MONGODB_PASSWORD/);
  });

  it('never exposes the password when describing the target', () => {
    const target = describeMongoTarget({
      MONGODB_PROTOCOL: 'mongodb+srv',
      MONGODB_HOST: 'cluster0.ab1cd.mongodb.net',
      MONGODB_USERNAME: 'tetuser',
      MONGODB_PASSWORD: 'sup3rsecret',
      MONGODB_DATABASE: 'tet2027',
    });

    expect(target).not.toContain('sup3rsecret');
    expect(target).toContain('tetuser');
    expect(target).toContain('cluster0.ab1cd.mongodb.net');
  });
});
