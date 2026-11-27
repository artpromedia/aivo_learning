"""Compatibility entrypoint for schedules installed before the IEP cutover.

The former worker converted a domain mastery score into a measured value for
every active goal in that domain. Goal-specific observations and educator
measurements are now recorded on their normal assessment and IEP entrypoints.
Existing CronJobs can finish a tick safely while operators remove the schedule.
"""

import logging

log = logging.getLogger(__name__)


def run_once() -> int:
    """Return the number of progress records written by this retired worker."""
    log.info("IEP mastery synchronization retired; use goal-linked measurements.")
    return 0


def main() -> None:
    logging.basicConfig(level=logging.INFO)
    run_once()


if __name__ == "__main__":
    main()
