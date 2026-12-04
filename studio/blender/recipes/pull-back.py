# pull-back: the push-in recipe run backwards. It opens tight on a detail of the object and pulls back to show all of it, landing
# a step wider on each beat word.
META = {
    'id': 'pull-back',
    'name': 'Pull-back',
    'vocab': ['pull-back'],
    'params': {'subject': 'any subject (default can)', 'finish': 'any finish', 'amount': '0.4', 'punch': '0.04'},
    'good_for': 'a reveal of scale or context: a detail first, then the whole object',
    'not_for': 'a shot whose first frame must already show the whole object (the hook frame), or anything flat',
    'sec_per_frame_1080': 0.22,
}


def build(ctx):
    return ctx.recipe('push-in').build(ctx, direction='out')
