import bcrypt from 'bcrypt';
import { body, validationResult } from 'express-validator';
import { User, languages } from '../models/index.js';
import { publicProfile } from '../middleware/auth.js';
import { bad, fields, handle, limit, ok, oneOf, string, unauthorized } from '../middleware/http.js';

const emailValidator = body('email').isString().bail().trim().isEmail().isLength({ max: 254 });
const dummyHash = bcrypt.hashSync('invalid account placeholder', 12);

function credentials(req, registration = false) {
  const allowed = registration ? ['name', 'email', 'password', 'preferredLanguage'] : ['email', 'password'];
  fields(req.body, allowed, ['email', 'password']);
  if (!validationResult(req).isEmpty()) throw bad('Invalid email address');
  const { email, password } = req.body;
  if (typeof password !== 'string' || Buffer.byteLength(password) > 72 || password.length < (registration ? 8 : 1)) {
    throw bad('Invalid password');
  }
  return { email: email.toLowerCase(), password };
}

export default function authRoutes(router, { auth }) {
  const authLimit = limit(15 * 60000, 25);
  router.post('/auth/register', authLimit, emailValidator, handle(async (req, res) => {
    const { email, password } = credentials(req, true);
    const name = string(req.body.name, 'name');
    const preferredLanguage = oneOf(req.body.preferredLanguage ?? 'en', languages, 'preferredLanguage');
    const user = await User.create({ email, name, preferredLanguage, passwordHash: await bcrypt.hash(password, 12) });
    ok(res, { user: publicProfile(user), accessToken: auth.issue(user) }, 201);
  }));
  router.post('/auth/login', authLimit, emailValidator, handle(async (req, res) => {
    const { email, password } = credentials(req);
    const user = await User.findOne({ email }).select('+passwordHash');
    const valid = await bcrypt.compare(password, user?.passwordHash ?? dummyHash);
    if (!user?.isActive || !valid) throw unauthorized();
    user.lastLoginAt = new Date();
    await user.save();
    ok(res, { user: publicProfile(user), accessToken: auth.issue(user) });
  }));
  router.get('/auth/me', auth.require(), (req, res) => ok(res, publicProfile(req.user)));
  router.patch('/auth/profile', auth.require(), handle(async (req, res) => {
    const input = fields(req.body, ['name', 'preferredLanguage']);
    if (!Object.keys(input).length) throw bad('No profile changes supplied');
    if (input.name !== undefined) string(input.name, 'name');
    if (input.preferredLanguage !== undefined) oneOf(input.preferredLanguage, languages, 'preferredLanguage');
    const user = await User.findByIdAndUpdate(req.user._id, { $set: input }, { new: true, runValidators: true });
    ok(res, publicProfile(user));
  }));
}
