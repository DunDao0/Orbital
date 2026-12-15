import { Quaternion, Vector3 } from "three";

/** Finite presentation-only movement. Manual controls retain ownership after cancel/settle. */
export class AtlasCameraTransition {
  private active = false;
  private readonly positionGoal = new Vector3();
  private readonly targetGoal = new Vector3();
  private readonly from = new Vector3();
  private readonly fromTarget = new Vector3();
  private readonly end = new Vector3();
  private readonly arc = new Quaternion();
  private readonly rotation = new Quaternion();
  private elapsed = 0;
  private originRadius = 0;
  private captured = false;
  private flight = false;
  private bank = 0;
  private initialBank = 0;
  private readonly east = new Vector3();
  private readonly look = new Vector3();

  start(position: Vector3, target: Vector3) {
    this.initialBank = this.bank;
    this.positionGoal.copy(position);
    this.targetGoal.copy(target);
    this.elapsed = 0;
    this.captured = false;
    this.flight = false;
    this.active = true;
  }

  get flying() { return this.flight; }
  get roll() { return this.bank; }

  fly() {
    this.initialBank = this.bank;
    this.elapsed = 0;
    this.flight = true;
    this.active = true;
    this.captured = false;
  }

  cancel() { this.active = false; this.flight = false; }

  update(position: Vector3, target: Vector3, deltaSeconds: number, reducedMotion: boolean) {
    if (!this.active) return;
    if (!this.captured) {
      this.from.copy(position).normalize();
      this.fromTarget.copy(target);
      this.originRadius = position.length();
      this.end.copy(this.positionGoal).normalize();
      this.arc.setFromUnitVectors(this.from, this.end);
      this.east.set(this.from.z, 0, -this.from.x);
      if (this.east.lengthSq() < 1e-6) this.east.set(1, 0, 0);
      this.east.normalize();
      this.captured = true;
    }
    this.elapsed += Math.max(0, deltaSeconds);
    const progress = reducedMotion ? 1 : Math.min(1, this.elapsed / 1.65);
    const smooth = progress * progress * (3 - 2 * progress);
    if (this.flight) {
      // Project the radial vertical onto the camera plane, including at high latitudes.
      // Constant angular speed on a great circle, with an aim point ahead.
      const angle = reducedMotion ? 0 : Math.min(1.45, Math.max(0, this.elapsed - 1.65) * .047);
      const lead = angle + .215;
      const altitude = .039 + .012 * Math.sin(angle * 3);
      position.copy(this.from).multiplyScalar(Math.cos(angle)).addScaledVector(this.east, Math.sin(angle))
        .multiplyScalar(this.originRadius + (1 + altitude - this.originRadius) * smooth);
      this.look.copy(this.from).multiplyScalar(Math.cos(lead)).addScaledVector(this.east, Math.sin(lead));
      target.lerpVectors(this.fromTarget, this.look, smooth);
      const distance = position.distanceTo(target);
      const along = position.dot(target) - position.lengthSq();
      const right = (position.z * target.x - position.x * target.z) * distance;
      const up = position.y * distance * distance - along * (target.y - position.y);
      this.bank = this.initialBank + (Math.atan2(-right, up) - this.initialBank) * smooth;
      if (angle >= 1.45 || reducedMotion) this.cancel();
      return;
    }
    this.bank = this.initialBank * (1 - smooth);
    if (progress === 1) {
      position.copy(this.positionGoal);
      target.copy(this.targetGoal);
      this.active = false;
    } else {
      this.rotation.identity().slerp(this.arc, smooth);
      position.copy(this.from).applyQuaternion(this.rotation)
        .multiplyScalar(this.originRadius + (this.positionGoal.length() - this.originRadius) * smooth);
      target.lerpVectors(this.fromTarget, this.targetGoal, smooth);
    }
  }
}
