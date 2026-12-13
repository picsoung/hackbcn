// Only used by the local integration harness and its dedicated Next server.
const RealDate = Date
const offset = RealDate.parse('2026-12-14T18:00:00+01:00') - RealDate.now()
global.Date = class extends RealDate {
  constructor(...args) {
    if (args.length) super(...args)
    else super(RealDate.now() + offset)
  }
  static now() {
    return RealDate.now() + offset
  }
}
