import os

import aws_cdk as cdk

from stack import CarMaintenanceStack

app = cdk.App()
CarMaintenanceStack(
    app, "CarMaintenanceTracker",
    env=cdk.Environment(
        account=os.environ.get("CDK_DEFAULT_ACCOUNT"),
        region=os.environ.get("CDK_DEPLOY_REGION", "us-east-2"),
    ),
    # Where the app is served (path /cars on the Ledger Acuity test site) and the
    # id of the test CloudFront distribution that serves it.
    site_origin=os.environ.get("CARS_SITE_ORIGIN", "https://test.ledgeracuity.com"),
    distribution_id=os.environ.get("CARS_DISTRIBUTION_ID", "EHNSSNX7XCXM6"),
    # Sender for temporary passwords. Must be on an SES identity verified in this
    # account and Region (the ledgeracuity.com domain identity already is).
    from_email=os.environ.get("CARS_FROM_EMAIL", "no-reply@ledgeracuity.com"),
)
app.synth()
