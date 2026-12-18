// ============================================================================
// 08-sky.js: Sun/Moon, Weapons, Bullets, Missiles, Missile Flame, Planet,
//            All 9 Planets (Mercury -> Pluto), Sky
// ============================================================================

// ---- SunMoon_Type ----
class SunMoon_Type extends Effect {
  constructor(imgPath, initialAngle) {
    super(Assets.get(imgPath), new Point(0, 0), ImagePasteMode.Transparent, EffectDock.Screen);
    this.REVOLVE_RADIUS = new PointD(Background.Size.Width * 0.5, Background.Size.Height * 0.5);
    this.REVOLVE_PERIOD = CONST.OneDay;
    this.INITIAL_ANGLE = initialAngle;
  }

  get LOC_ANGLE() {
    return this.INITIAL_ANGLE + (Statistics.PlayTime / this.REVOLVE_PERIOD) * (2.0 * Math.PI);
  }

  GetLOC() {
    const x = (0.5 * Block.Width - Pod.POS.X) * (Background.Size.Width / Block.Width) + 0.5 * Background.Size.Width;
    const y = Background.WorldToClientD(new PointD(0.0, 0.0)).Y;
    const a = this.LOC_ANGLE;
    return new PointD(x + Math.sin(a) * this.REVOLVE_RADIUS.X, y - Math.cos(a) * this.REVOLVE_RADIUS.Y);
  }

  GetREGION() {
    const p1 = Background.WorldToClient(new PointD(0, Math.max(-1e6, Sky.MaxHeight)));
    const p2 = Background.WorldToClient(new PointD(Block.Width, 0));
    return p1.getRectangle(p2);
  }
}

// ---- Missile_Flame ----
class Missile_Flame extends Effect {
  constructor(loc, jetSpeed, initialRadius, finalRadius, period, yellowPeriod = 1.0 / 3.0, redPeriod = 2.0 / 3.0) {
    super(null, loc, ImagePasteMode.Gradient, EffectDock.World);
    this.SPEED = jetSpeed.add(M.asAngle(RANDOM.nextDouble(Math.PI)).mul(jetSpeed.abs()).mul(0.2));
    this.RADIUS_SPEED = (finalRadius - initialRadius) / (CONST.UpdateFrequency * period);
    this.RADIUS = initialRadius;
    this.TIME = 0.0;
    this.PERIOD = period;
    this.YELLOW_PERIOD = yellowPeriod;
    this.RED_PERIOD = redPeriod;
    this.YELLOW_COLOR = Color.fromArgb(64, 255, 255, 0);
    this.RED_COLOR = Color.fromArgb(64, 255, 0, 0);
    this.BLACK_COLOR = Color.fromArgb(64, 0, 0, 0);
  }

  Process() {
    this.SPEED = this.SPEED.mul(0.995);
    this.LOC = this.LOC.add(this.SPEED);
    this.RADIUS += this.RADIUS_SPEED;
    this.TIME += 1.0 / CONST.UpdateFrequency;
    if (this.TIME >= this.PERIOD) this.DISPOSED = true;
  }

  _getColor() {
    if (this.TIME <= this.PERIOD * this.YELLOW_PERIOD) {
      return this.YELLOW_COLOR.merge(this.RED_COLOR, this.TIME / (this.PERIOD * this.YELLOW_PERIOD));
    }
    if (this.TIME <= this.PERIOD * this.RED_PERIOD) {
      return this.RED_COLOR.merge(this.BLACK_COLOR, (this.TIME - this.PERIOD * this.YELLOW_PERIOD) / (this.PERIOD * (this.RED_PERIOD - this.YELLOW_PERIOD)));
    }
    return this.BLACK_COLOR.multiplyA((this.PERIOD - this.TIME) / (this.PERIOD * (1.0 - this.RED_PERIOD)));
  }

  DrawImage(bac) {
    const p = this.GetScreenLocation();
    bac.drawCircle(p, this.RADIUS, this._getColor());
  }
}

// ---- Bullet / GunBullet / CannonBall / Missile ----
class Bullet extends Effect {
  static DISAPPEAR_PERIOD = 0.5;

  constructor(planet, parent, image, explodeCnt, explodePeriod) {
    super(image, parent.Reveal_GetLOC(), ImagePasteMode.Transparent, EffectDock.World);
    this.PLANET = planet;
    this.PARENT = parent;
    this.SPEED = new PointD(Math.sin(parent.ANGLE), -Math.cos(parent.ANGLE)).mul(parent.BULLET_SPEED);
    this.ENDURANCE = parent.ENDURANCE + Bullet.DISAPPEAR_PERIOD;
    this.EXPLODE_CNT = explodeCnt;
    this.EXPLODE_PERIOD = explodePeriod;
  }

  GetSpeed(timeshrink) {
    return this.SPEED.div(CONST.UpdateFrequency).mul(timeshrink);
  }

  _processStep(timeshrink) {
    const spd = this.GetSpeed(timeshrink);
    if (Math.abs(spd.X) > 0.3 * Pod.Size.Width || Math.abs(spd.Y) > 0.3 * Pod.Size.Height) {
      this._processStep(timeshrink * 0.5);
      this._processStep(timeshrink * 0.5);
    } else {
      this.LOC = this.LOC.add(spd);
      if (this.ENDURANCE > Bullet.DISAPPEAR_PERIOD && this.GetLOC().atRangeCenter(Pod.POS, Pod.Size.toPointD().div(Block.Size))) {
        Health.ReceiveAttack(this.PARENT.DAMAGE);
        for (let a = Directions.Up; a <= Directions.Right; a++) {
          Background.IMPACK_EFFECT.add(new ImpactEffect(a, 0.5, 0.1, Color.fromArgb(255, 0, 0), 0.25));
        }
        for (let i = 0; i < this.EXPLODE_CNT; i++) {
          Background.OBJECTS.add(new Explode(Pod.POS, Pod.Size, 0.5, this.EXPLODE_PERIOD));
        }
        this.ENDURANCE = Bullet.DISAPPEAR_PERIOD;
      }
    }
  }

  Process() {
    this._processStep(1.0);
    this.ENDURANCE -= 1.0 / CONST.UpdateFrequency;
    if (this.ENDURANCE <= 0.0) this.DISPOSED = true;
    else if (this.ENDURANCE < Bullet.DISAPPEAR_PERIOD) this.IMAGE_PASTE_MODE = ImagePasteMode.Gradient;
    else if (!Pod.POS.atRangeRect(this.PLANET.AREA) || !this.GetLOC().atRangeRect(this.PLANET.AREA) || this.PLANET.BLOOD <= 0.0) {
      this.ENDURANCE = Bullet.DISAPPEAR_PERIOD;
    }
  }

  DrawImage(bac) {
    if (this.ENDURANCE <= 0) return;
    const p = this.GetScreenLocation();
    const angle = this.GetSpeed(1.0).angle();
    const ctx = bac.ctx;
    ctx.save();
    if (this.ENDURANCE < Bullet.DISAPPEAR_PERIOD) {
      ctx.globalAlpha = M.confine(this.ENDURANCE / Bullet.DISAPPEAR_PERIOD, 0, 1);
    }
    ctx.translate(p.X, p.Y);
    ctx.rotate(angle);
    ctx.drawImage(this.IMAGE.canvas, -this.IMAGE.width * 0.5, -this.IMAGE.height * 0.5);
    ctx.restore();
  }
}

class GunBullet extends Bullet {
  constructor(planet, parent) {
    super(planet, parent, Assets.get("Picture/Sky/Weapon/Gun Bullet.png"), 1, 0.0);
  }
}

class CannonBall extends Bullet {
  constructor(planet, parent) {
    super(planet, parent, Assets.get("Picture/Sky/Weapon/Cannon Ball.png"), 2, 0.5);
  }
  Process() {
    super.Process();
    this.SPEED.Y += CONST.GRAVITY_ACCELERATE;
  }
}

class Missile extends Bullet {
  constructor(planet, parent) {
    super(planet, parent, Assets.get("Picture/Sky/Weapon/Missile.png"), 5, 1.0);
    this.SPEED = new PointD(parent.BULLET_SPEED, parent.ANGLE); // X=speed, Y=angle
    this.TURN_PERIOD = parent.MISSILE_TURN_PERIOD;
  }
  GetSpeed(timeshrink) {
    return M.asAngle(this.SPEED.Y).mul(this.SPEED.X / CONST.UpdateFrequency * timeshrink);
  }
  Process() {
    super.Process();
    this.SPEED.Y = M.approachAngle(this.SPEED.Y, Pod.POS.sub(this.GetLOC()).angle(), this.TURN_PERIOD);
    if (RANDOM.nextDouble() <= 0.5) {
      const spd = this.GetSpeed(1.0);
      const h = spd.hypot();
      if (h > 0) {
        const jet = spd.add(spd.neg().div(h).mul(2.0 / CONST.UpdateFrequency));
        Background.UNDER.add(new Missile_Flame(this.GetLOC(), jet, 3.0, 5.0, 2.0));
      }
    }
  }
}

// ---- WeaponInfo & Weapons ----
class WeaponInfo {
  constructor(parent = null, turnAroundPeriod = 5, bulletSpeed = 5, firePeriod = 1, damage = 10, endurance = 20) {
    this.Parent = parent;
    this.TurnAroundPeriod = turnAroundPeriod;
    this.BulletSpeed = bulletSpeed;
    this.FirePeriod = firePeriod;
    this.Damage = damage;
    this.Endurance = endurance;
  }
  SetBase(parent, turnaroundperiod) { this.Parent = parent; this.TurnAroundPeriod = turnaroundperiod; return this; }
  SetBullet(damage, fireperiod, bulletspeed, endurance) {
    this.Damage = damage; this.FirePeriod = fireperiod; this.BulletSpeed = bulletspeed; this.Endurance = endurance; return this;
  }
  SetFirePeriod(v) { this.FirePeriod = v; return this; }
  SetDamage(v) { this.Damage = v; return this; }
  SetBulletSpeed(v) { this.BulletSpeed = v; return this; }
}

class Weapon extends Effect {
  constructor(parent, image, rotatePeriod, bulletSpeed, firePeriod, damage, endurance, weaponType, adjustAngle = 0.0) {
    super(image, new PointD(0, 0), ImagePasteMode.Transparent, EffectDock.World);
    this.PARENT = parent;
    this.ANGLE = RANDOM.nextDouble(Math.PI);
    this.ROTATE_PERIOD = rotatePeriod;
    this.BULLET_SPEED = bulletSpeed;
    this.FIRE_PERIOD = firePeriod;
    this.DAMAGE = damage;
    this.ENDURANCE = endurance;
    this.REMAIN_FIRE_TIME = RANDOM.nextDouble(0.0, firePeriod);
    this.WEAPON_TYPE = weaponType;
    this.PROTRUDE = image.Height * 0.2 / Block.Size.Height;
    this.ADJUST_ANGLE = adjustAngle;
    this.BULLET = new Set();
  }

  Reveal_GetLOC() { return this.GetLOC(); }
  GetTargetANGLE() { return this.ANGLE; }
  GetLOC() {
    return this.PARENT.Reveal_GetLOC().add(new PointD(Math.sin(this.ANGLE), -Math.cos(this.ANGLE)).mul(this.PARENT.RADIUS + this.PROTRUDE));
  }

  _spawnBullet() {
    if (this.WEAPON_TYPE === WeaponType.Gun) return new GunBullet(this.PARENT, this);
    if (this.WEAPON_TYPE === WeaponType.Cannon) return new CannonBall(this.PARENT, this);
    return new Missile(this.PARENT, this);
  }

  Process() {
    for (const b of Array.from(this.BULLET)) {
      b.Process();
      if (b.DISPOSED) this.BULLET.delete(b);
    }
    if (this.PARENT.BLOOD > 0.0) {
      this.ANGLE = M.approachAngle(this.ANGLE, this.GetTargetANGLE() + this.ADJUST_ANGLE, this.ROTATE_PERIOD);
    } else {
      this.IMAGE_PASTE_MODE = ImagePasteMode.Gradient;
    }
    if (Game.GAME_OVERED === null && Pod.POS.atRangeRect(this.PARENT.AREA) && this.PARENT.BLOOD > 0.0) {
      this.REMAIN_FIRE_TIME -= 1.0 / CONST.UpdateFrequency;
    }
    if (this.REMAIN_FIRE_TIME <= 0.0) {
      this.BULLET.add(this._spawnBullet());
      this.REMAIN_FIRE_TIME += this.FIRE_PERIOD;
    }
  }

  DrawImage(bac) {
    for (const b of this.BULLET) b.DrawImage(bac);
    if (this.PARENT.BLOOD <= 0.0 && this.PARENT.DEAD_TIME > this.PARENT.DEAD_PERIOD) return;
    const p = this.GetScreenLocation();
    const ctx = bac.ctx;
    ctx.save();
    if (this.PARENT.BLOOD <= 0.0 && this.PARENT.DEAD_TIME > 0.0) {
      ctx.globalAlpha = M.confine(1.0 - this.PARENT.DEAD_TIME / this.PARENT.DEAD_PERIOD, 0, 1);
    }
    ctx.translate(p.X, p.Y);
    ctx.rotate(this.ANGLE);
    ctx.drawImage(this.IMAGE.canvas, -this.IMAGE.width * 0.5, -this.IMAGE.height * 0.5);
    ctx.restore();
  }
}

class Gun extends Weapon {
  constructor(info, adjustAngle = 0.0) {
    super(info.Parent, Assets.get("Picture/Sky/Weapon/Gun.png"), info.TurnAroundPeriod, info.BulletSpeed, info.FirePeriod, info.Damage, info.Endurance, WeaponType.Gun, adjustAngle);
  }
  GetTargetANGLE() { return Pod.POS.sub(this.GetLOC()).angle(); }
}

class Cannon extends Weapon {
  constructor(info, adjustAngle = 0.0) {
    super(info.Parent, Assets.get("Picture/Sky/Weapon/Cannon.png"), info.TurnAroundPeriod, info.BulletSpeed, info.FirePeriod, info.Damage, info.Endurance, WeaponType.Cannon, adjustAngle);
  }
  GetTargetANGLE() { return Pod.POS.sub(this.GetLOC()).angle(); }
}

class Missile_Launcher extends Weapon {
  constructor(info, gyrationRadius, adjustAngle = 0.0) {
    super(info.Parent, Assets.get("Picture/Sky/Weapon/Missile Launcher.png"), info.TurnAroundPeriod, info.BulletSpeed, info.FirePeriod, info.Damage, info.Endurance, WeaponType.Missile, adjustAngle);
    this.MISSILE_TURN_PERIOD = Math.PI * gyrationRadius / info.BulletSpeed;
  }
  GetTargetANGLE() { return Pod.POS.sub(this.GetLOC()).angle(); }
}

class Strafe_Gun extends Gun {
  constructor(info, strafeDis, strafePeriod, initialAngle = Number.MAX_VALUE) {
    super(info);
    this.STRAFE_DIS = strafeDis;
    this.STRAFE_PERIOD = strafePeriod;
    this.STRAFE_ANGLE = initialAngle === Number.MAX_VALUE ? RANDOM.nextDouble(Math.PI) : initialAngle;
  }
  GetTargetANGLE() { return super.GetTargetANGLE() + Math.cos(this.STRAFE_ANGLE) * this.STRAFE_DIS; }
  Process() {
    super.Process();
    if (this.PARENT.DEAD) return;
    this.STRAFE_ANGLE += 2.0 * Math.PI / (CONST.UpdateFrequency * this.STRAFE_PERIOD);
  }
}

class Strafe_Cannon extends Cannon {
  constructor(info, strafeDis, strafePeriod, initialAngle = Number.MAX_VALUE) {
    super(info);
    this.STRAFE_DIS = strafeDis;
    this.STRAFE_PERIOD = strafePeriod;
    this.STRAFE_ANGLE = initialAngle === Number.MAX_VALUE ? RANDOM.nextDouble(Math.PI) : initialAngle;
  }
  GetTargetANGLE() { return super.GetTargetANGLE() + Math.cos(this.STRAFE_ANGLE) * this.STRAFE_DIS; }
  Process() {
    super.Process();
    if (this.PARENT.DEAD) return;
    this.STRAFE_ANGLE += 2.0 * Math.PI / (CONST.UpdateFrequency * this.STRAFE_PERIOD);
  }
}

class Strafe_Missile_Launcher extends Missile_Launcher {
  constructor(info, gyrationRadius, strafeDis, strafePeriod, initialAngle = Number.MAX_VALUE) {
    super(info, gyrationRadius);
    this.STRAFE_DIS = strafeDis;
    this.STRAFE_PERIOD = strafePeriod;
    this.STRAFE_ANGLE = initialAngle === Number.MAX_VALUE ? RANDOM.nextDouble(Math.PI) : initialAngle;
  }
  GetTargetANGLE() { return super.GetTargetANGLE() + Math.cos(this.STRAFE_ANGLE) * this.STRAFE_DIS; }
  Process() {
    super.Process();
    if (this.PARENT.DEAD) return;
    this.STRAFE_ANGLE += 2.0 * Math.PI / (CONST.UpdateFrequency * this.STRAFE_PERIOD);
  }
}

class Whirl_Gun extends Gun {
  constructor(info, initialAngle, clockwise) {
    super(info);
    this.ANGLE = initialAngle;
    this.CLOCKWISE = clockwise;
  }
  GetTargetANGLE() { return this.ANGLE; }
  Process() {
    super.Process();
    if (this.PARENT.DEAD) return;
    const d = 2.0 * Math.PI / (CONST.UpdateFrequency * this.ROTATE_PERIOD);
    this.ANGLE += this.CLOCKWISE ? d : -d;
  }
}

class Whirl_Cannon extends Cannon {
  constructor(info, initialAngle, clockwise) {
    super(info);
    this.ANGLE = initialAngle;
    this.CLOCKWISE = clockwise;
  }
  GetTargetANGLE() { return this.ANGLE; }
  Process() {
    super.Process();
    if (this.PARENT.DEAD) return;
    const d = 2.0 * Math.PI / (CONST.UpdateFrequency * this.ROTATE_PERIOD);
    this.ANGLE += this.CLOCKWISE ? d : -d;
  }
}

class Whirl_Missile_Launcher extends Missile_Launcher {
  constructor(info, gyrationRadius, initialAngle, clockwise) {
    super(info, gyrationRadius);
    this.ANGLE = initialAngle;
    this.CLOCKWISE = clockwise;
  }
  GetTargetANGLE() { return this.ANGLE; }
  Process() {
    super.Process();
    if (this.PARENT.DEAD) return;
    const d = 2.0 * Math.PI / (CONST.UpdateFrequency * this.ROTATE_PERIOD);
    this.ANGLE += this.CLOCKWISE ? d : -d;
  }
}

// ---- Planet Base ----
class Planet extends Effect {
  constructor(text, radius, area, maxHealth, reward) {
    super(Assets.get(`Picture/Sky/Planet/${text}.png`), RANDOM.nextPointD(area), ImagePasteMode.Transparent, EffectDock.World);
    this.TEXT = text;
    this.RADIUS = radius;
    this.AREA = area;
    this.BLOOD = maxHealth;
    this.MAX_BLOOD = maxHealth;
    this.REWARD = reward;
    this.DEAD = false;
    this.RED_RATIO = 0.0;
    this.MAX_RED_RATIO = 0.5;
    this.RED_PERIOD = 0.5;
    this.BLOOD_PERIOD = 2.0;
    this.BLOOD_FADE_PERIOD = 1.0;
    this.BLOOD_TIME = 1.0;
    this.DEAD_TIME = 0.0;
    this.DEAD_PERIOD = 1.0;
    this.ARROW = new Arrow(0.0);
    this.TARGET_LOC = this.LOC.clone();
    this.STAY_PERIOD = 10.0;
    this.STAY_TIME_REMAIN = 10.0;
    this.MOVE_SPEED = 1.0;
    this.WEAPON = [];
    // Pre-bake labeled planet surface for crisp fast drawing
    this.LABELED_IMG = this.IMAGE.clone();
    const labelBmp = TextGfx.fitToSize(text, new Size(Math.floor(this.IMAGE.Width * 0.85), Math.floor(this.IMAGE.Height * 0.4)), Color.fromArgb(255, 255, 255), true, StringAlign.Middle);
    this.LABELED_IMG.paste(labelBmp, this.LABELED_IMG.half().sub(labelBmp.half()), ImagePasteMode.Transparent);
  }

  Reveal_GetLOC() { return this.GetLOC(); }

  _checkCrash() {
    if (Pod.POS.sub(this.GetLOC()).hypot() > this.RADIUS) return;
    let angle = Pod.SPEED.angle();
    const podspeedabs = Pod.SPEED.hypot();
    const impulseangle = this.GetLOC().sub(Pod.POS).angle();
    Pod.POS = this.GetLOC().add(M.asAngle(impulseangle + Math.PI).mul(this.RADIUS));
    angle = impulseangle + (impulseangle - angle) + Math.PI;
    const afterspeed = M.asAngle(angle).mul(podspeedabs);
    let impulse = Pod.SPEED.sub(afterspeed).abs().hypot() * Pod.MASS;
    Pod.SPEED = afterspeed;
    impulse /= 5000.0;
    Health.ReceiveAttack(impulse);
    this.BLOOD -= impulse;
    this.RED_RATIO = this.MAX_RED_RATIO;
    this.BLOOD_TIME = this.BLOOD_PERIOD;
  }

  Process() {
    if (this.BLOOD <= 0.0) {
      if (!this.DEAD) {
        Money.VALUE += this.REWARD;
        Win8Message.Add("You Defeat " + this.TEXT + ", You Earn $" + this.REWARD + "!", Color.fromArgb(128, 255, 255, 0));
      }
      this.DEAD = true;
      this.DEAD_TIME += 1.0 / CONST.UpdateFrequency;
      if (this.DEAD_TIME >= this.DEAD_PERIOD) {
        this.DISPOSED = true;
        return;
      }
      this.IMAGE_PASTE_MODE = ImagePasteMode.Gradient;
      Block.OBJECTS.add(new Explode(this.GetLOC(), new Size(Math.round(this.RADIUS * Block.Size.Width), Math.round(this.RADIUS * Block.Size.Height)), 0.5));
      this.ARROW.ACTIVE = false;
    } else if (Pod.POS.atRangeRect(this.AREA)) {
      this.ARROW.ACTIVE = true;
      this.ARROW.ANGLE = this.GetLOC().sub(Pod.POS).angle();
    } else {
      this.BLOOD = this.MAX_BLOOD;
      this.ARROW.ACTIVE = false;
    }
    if (this.BLOOD > 0.0) {
      this.STAY_TIME_REMAIN -= 1.0 / CONST.UpdateFrequency;
      this.LOC = this.LOC.approach(this.TARGET_LOC, this.MOVE_SPEED / CONST.UpdateFrequency);
      if (this.STAY_TIME_REMAIN <= 1.0) {
        this.STAY_TIME_REMAIN += this.STAY_PERIOD;
        this.TARGET_LOC = RANDOM.nextPointD(this.AREA);
      }
    }
    for (const w of this.WEAPON) w.Process();
    this.RED_RATIO = M.approach(this.RED_RATIO, 0.0, this.MAX_RED_RATIO / (CONST.UpdateFrequency * this.RED_PERIOD));
    this._checkCrash();
    this.BLOOD_TIME -= 1.0 / CONST.UpdateFrequency;
  }

  DrawImage(bac) {
    for (const w of this.WEAPON) w.DrawImage(bac);
    if (this.BLOOD <= 0.0 && this.DEAD_TIME >= this.DEAD_PERIOD) return;
    let img = this.LABELED_IMG;
    if (this.RED_RATIO > 0.01) {
      img = this.LABELED_IMG.clone().mergeRGB(Color.fromArgb(255, 0, 0), this.RED_RATIO);
    }
    const p = this.GetScreenLocation();
    const ctx = bac.ctx;
    ctx.save();
    if (this.BLOOD <= 0.0) ctx.globalAlpha = M.confine(1.0 - this.DEAD_TIME / this.DEAD_PERIOD, 0, 1);
    ctx.drawImage(img.canvas, Math.round(p.X - img.Width * 0.5), Math.round(p.Y - img.Height * 0.5));
    ctx.restore();

    // Blood bar
    if (this.BLOOD_TIME > 0.0 && this.BLOOD > 0.0) {
      const alpha = this.BLOOD_TIME < this.BLOOD_FADE_PERIOD ? M.confine(this.BLOOD_TIME / this.BLOOD_FADE_PERIOD, 0, 1) : 1.0;
      const bw = 200, bh = 10;
      const bx = Math.round(p.X - bw * 0.5), by = Math.round(p.Y - 110 - bh * 0.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgb(128,128,128)";
      ctx.fillRect(bx, by, bw, bh);
      const fillW = Math.round((this.BLOOD / this.MAX_BLOOD) * bw);
      if (fillW > 0) {
        ctx.fillStyle = "rgb(255,0,0)";
        ctx.fillRect(bx, by, fillW, bh);
      }
      ctx.restore();
    }
  }
}

// ---- All 9 Planets (100% verbatim weapon loadouts, areas, HP, rewards) ----
class Mercury extends Planet {
  constructor() {
    super("Mercury", 2.0, new Rect(0, -200, Block.Width, 100), 100.0, 1000000);
    const info = new WeaponInfo().SetBase(this, 5.0).SetBullet(20.0, 2.0, 3.0, 20.0);
    this.WEAPON.push(new Gun(info));
    this.WEAPON.push(new Strafe_Gun(info.SetFirePeriod(0.2).SetDamage(10.0), 45.0 * Math.PI / 180.0, 4.0));
  }
}

class Venus extends Planet {
  constructor() {
    super("Venus", 2.0, new Rect(0, -300, Block.Width, 100), 500.0, 10000000);
    const info = new WeaponInfo().SetBase(this, 5.0).SetBullet(50.0, 2.0, 5.0, 20.0);
    this.WEAPON.push(new Cannon(info));
    info.SetDamage(30.0).SetFirePeriod(0.25);
    this.WEAPON.push(new Strafe_Gun(info, 30.0 * Math.PI / 180.0, 3.0, 0.0));
    this.WEAPON.push(new Strafe_Gun(info, 30.0 * Math.PI / 180.0, 3.0, Math.PI));
  }
}

class Earth extends Planet {
  constructor() {
    super("Earth", 2.0, new Rect(0, -400, Block.Width, 100), 500.0, 50000000);
    const info = new WeaponInfo().SetBase(this, 4.5).SetBullet(50.0, 0.5, 7.5, 20.0);
    this.WEAPON.push(new Strafe_Cannon(info, 30.0 * Math.PI / 180.0, 3.0, 0.0));
    this.WEAPON.push(new Strafe_Cannon(info, 30.0 * Math.PI / 180.0, 3.0, Math.PI));
    info.SetDamage(30.0).SetFirePeriod(0.1).SetBulletSpeed(7.5);
    info.TurnAroundPeriod = 2.5;
    this.WEAPON.push(new Whirl_Gun(info, 0, true));
  }
}

class Mars extends Planet {
  constructor() {
    super("Mars", 2.0, new Rect(0, -500, Block.Width, 100), 500.0, 200000000);
    const info = new WeaponInfo().SetBase(this, 4.0).SetBullet(7.5, 0.1, 7.5, 20.0);
    this.WEAPON.push(new Strafe_Gun(info, 30.0 * Math.PI / 180.0, 3.0, 0.0));
    this.WEAPON.push(new Strafe_Gun(info, 30.0 * Math.PI / 180.0, 3.0, 2.0 / 3.0 * Math.PI));
    this.WEAPON.push(new Strafe_Gun(info, 30.0 * Math.PI / 180.0, 3.0, 4.0 / 3.0 * Math.PI));
    info.SetDamage(100.0).SetFirePeriod(5.0).SetBulletSpeed(2.0);
    this.WEAPON.push(new Missile_Launcher(info, 5.0));
  }
}

class Jupiter extends Planet {
  constructor() {
    super("Jupiter", 2.0, new Rect(0, -600, Block.Width, 100), 500.0, 1000000000);
    const info = new WeaponInfo().SetBase(this, 3.5).SetBullet(7.5, 0.1, 7.5, 20.0);
    this.WEAPON.push(new Strafe_Gun(info, 30.0 * Math.PI / 180.0, 3.0, 0.0));
    this.WEAPON.push(new Strafe_Gun(info, 30.0 * Math.PI / 180.0, 3.0, 2.0 / 3.0 * Math.PI));
    this.WEAPON.push(new Strafe_Gun(info, 30.0 * Math.PI / 180.0, 3.0, 4.0 / 3.0 * Math.PI));
    info.SetDamage(200.0).SetFirePeriod(1.0).SetBulletSpeed(10.0);
    this.WEAPON.push(new Whirl_Cannon(info, 0.0, true));
    this.WEAPON.push(new Whirl_Cannon(info, 2.0 / 3.0 * Math.PI, true));
    this.WEAPON.push(new Whirl_Cannon(info, 4.0 / 3.0 * Math.PI, true));
  }
}

class Saturn extends Planet {
  constructor() {
    super("Saturn", 2.0, new Rect(0, -700, Block.Width, 100), 500.0, 5000000000);
    const info = new WeaponInfo().SetBase(this, 3.5).SetBullet(10.0, 0.1, 7.5, 20.0);
    this.WEAPON.push(new Strafe_Gun(info, 30.0 * Math.PI / 180.0, 3.0, 0.0));
    this.WEAPON.push(new Strafe_Gun(info, 30.0 * Math.PI / 180.0, 3.0, 2.0 / 3.0 * Math.PI));
    this.WEAPON.push(new Strafe_Gun(info, 30.0 * Math.PI / 180.0, 3.0, 4.0 / 3.0 * Math.PI));
    info.SetDamage(200.0).SetFirePeriod(5.0).SetBulletSpeed(5.0);
    this.WEAPON.push(new Missile_Launcher(info, 4.0));
  }
}

class Uranus extends Planet {
  constructor() {
    super("Uranus", 2.0, new Rect(0, -800, Block.Width, 100), 500.0, 20000000000);
    const info = new WeaponInfo().SetBase(this, 3.0).SetBullet(100.0, 1.0, 7.5, 20.0);
    this.WEAPON.push(new Strafe_Missile_Launcher(info, 3.5, 45.0 * Math.PI / 180.0, 3.0, 0.0));
    this.WEAPON.push(new Strafe_Missile_Launcher(info, 3.5, 45.0 * Math.PI / 180.0, 3.0, 2.0 / 3.0 * Math.PI));
    this.WEAPON.push(new Strafe_Missile_Launcher(info, 3.5, 45.0 * Math.PI / 180.0, 3.0, 4.0 / 3.0 * Math.PI));
  }
}

class Neptune extends Planet {
  constructor() {
    super("Neptune", 2.0, new Rect(0, -900, Block.Width, 100), 500.0, 100000000000);
    const info = new WeaponInfo().SetBase(this, 3.0).SetBullet(100.0, 1.5, 7.5, 20.0);
    this.WEAPON.push(new Whirl_Missile_Launcher(info, 2.0, 0.0, true));
    this.WEAPON.push(new Whirl_Missile_Launcher(info, 2.0, 2.0 * Math.PI / 3.0, true));
    this.WEAPON.push(new Whirl_Missile_Launcher(info, 2.0, 4.0 * Math.PI / 3.0, true));
    info.SetBase(this, 3.0).SetBullet(50.0, 0.5, 15.0, 20.0);
    this.WEAPON.push(new Whirl_Cannon(info, 0.0, false));
    this.WEAPON.push(new Whirl_Cannon(info, 2.0 * Math.PI / 3.0, false));
    this.WEAPON.push(new Whirl_Cannon(info, 4.0 * Math.PI / 3.0, false));
  }
}

class Pluto extends Planet {
  constructor() {
    super("Pluto", 2.0, new Rect(0, -1500, Block.Width, 500), 500.0, 1000000000000);
    const info = new WeaponInfo().SetBase(this, Number.MAX_VALUE).SetBullet(100.0, 1.0, 7.5, 20.0);
    this.WEAPON.push(new Whirl_Missile_Launcher(info, 2.0, 0.0, true));
    this.WEAPON.push(new Whirl_Missile_Launcher(info, 2.0, 0.5 * Math.PI, true));
    this.WEAPON.push(new Whirl_Missile_Launcher(info, 2.0, 1.0 * Math.PI, true));
    this.WEAPON.push(new Whirl_Missile_Launcher(info, 2.0, 1.5 * Math.PI, true));
    info.SetBase(this, 2.0).SetBullet(50.0, 0.5, 15.0, 20.0);
    this.WEAPON.push(new Whirl_Cannon(info, 0.0, false));
    this.WEAPON.push(new Whirl_Cannon(info, 0.5 * Math.PI, false));
    this.WEAPON.push(new Whirl_Cannon(info, 1.0 * Math.PI, false));
    this.WEAPON.push(new Whirl_Cannon(info, 1.5 * Math.PI, false));
    info.SetBase(this, 2.0).SetBullet(10.0, 0.2, 20.0, 20.0);
    this.WEAPON.push(new Whirl_Gun(info, 0.0, true));
    this.WEAPON.push(new Whirl_Gun(info, 0.5 * Math.PI, true));
    this.WEAPON.push(new Whirl_Gun(info, 1.0 * Math.PI, true));
    this.WEAPON.push(new Whirl_Gun(info, 1.5 * Math.PI, true));
    info.SetBase(this, 2.0).SetBullet(20.0, 0.1, 30.0, 10.0);
    this.WEAPON.push(new Gun(info));
    this.WEAPON.push(new Strafe_Gun(info, 15.0 * Math.PI / 180.0, 2.0, 0.0));
    this.WEAPON.push(new Cannon(info));
    this.WEAPON.push(new Strafe_Cannon(info, 15.0 * Math.PI / 180.0, 2.0, Math.PI));
  }
}

// ---- Sky ----
const Sky = {
  SPACE_LOW_BOUND: -50.0,
  PLANET_DEFEAT: 0,
  PLANETS: [],
  Sun: null,
  Moon: null,

  get MaxHeight() {
    if (Sky.PLANETS.length === 0) return -1e12;
    return Sky.PLANETS[0].AREA.Y;
  },

  get LIGHTNESS() {
    return 0.5 * Math.cos(2.0 * Math.PI * Statistics.DaysPassed) + 0.5;
  },

  GetColorByWorldY(worldy) {
    if (worldy <= Sky.MaxHeight) return Color.fromArgb(128, 128, 128);
    if (worldy <= Sky.SPACE_LOW_BOUND) return Color.fromArgb(0, 0, 0);
    const ratio = worldy / Sky.SPACE_LOW_BOUND;
    return Color.fromArgb(128, 128, 255).multiplyRGB(0.5 + 0.5 * Sky.LIGHTNESS).merge(Color.fromArgb(0, 0, 0), ratio);
  },

  Process() {
    for (let i = 0; i < Sky.PLANETS.length; i++) Sky.PLANETS[i].Process();
    while (Sky.PLANETS.length > 0 && Sky.PLANETS[0].DISPOSED) {
      Sky.PLANETS.shift();
      Sky.PLANET_DEFEAT++;
    }
  },

  DrawImage(bac) {
    Sky.Sun.DrawImage(bac);
    Sky.Moon.DrawImage(bac);
    for (let i = 0; i < Sky.PLANETS.length; i++) Sky.PLANETS[i].DrawImage(bac);
  },

  InitialComponents() {
    Sky.PLANET_DEFEAT = 0;
    Sky.Sun = new SunMoon_Type("Picture/Sky/Sun/Base.png", 0.0);
    Sky.Moon = new SunMoon_Type("Picture/Sky/Moon.png", Math.PI);
    Sky.PLANETS = [
      new Mercury(), new Venus(), new Earth(), new Mars(),
      new Jupiter(), new Saturn(), new Uranus(), new Neptune(), new Pluto()
    ];
  },

  SaveString() { return String(Sky.PLANET_DEFEAT); },
  LoadString(s) {
    Sky.PLANET_DEFEAT = parseInt(s, 10) || 0;
    for (let i = 0; i < Sky.PLANET_DEFEAT && Sky.PLANETS.length > 0; i++) Sky.PLANETS.shift();
  }
};
