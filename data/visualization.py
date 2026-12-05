
import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns
import os

# Load cleaned dataset
df = pd.read_csv("data/patients_cleaned.csv")

# Create graphs folder
os.makedirs("graphs", exist_ok=True)

# Set graph style
sns.set_theme(style="whitegrid")

# 1. Patient Age Distribution
plt.figure(figsize=(8, 5))
sns.histplot(df["age"], bins=10, kde=True)
plt.title("Patient Age Distribution")
plt.xlabel("Age")
plt.ylabel("Number of Patients")
plt.tight_layout()
plt.savefig("graphs/age_distribution.png")
plt.show()
plt.close()

# 2. Most Common Symptoms
symptom_counts = (
    df["symptoms"]
    .dropna()
    .str.split(", ")
    .explode()
    .value_counts()
)

symptom_counts = symptom_counts[
    symptom_counts.index != "Not reported"
]

plt.figure(figsize=(9, 5))
sns.barplot(x=symptom_counts.values, y=symptom_counts.index)
plt.title("Most Common Symptoms")
plt.xlabel("Number of Patients")
plt.ylabel("Symptoms")
plt.tight_layout()
plt.savefig("graphs/common_symptoms.png")
plt.show()
plt.close()

# 3. Symptom Duration Distribution
plt.figure(figsize=(8, 5))
sns.histplot(df["symptom_duration_days"], bins=10, kde=True)
plt.title("Symptom Duration Distribution")
plt.xlabel("Duration (Days)")
plt.ylabel("Number of Patients")
plt.tight_layout()
plt.savefig("graphs/symptom_duration.png")
plt.show()
plt.close()

# 4. Medical History Analysis
plt.figure(figsize=(9, 5))
sns.countplot(
    data=df,
    y="medical_history",
    order=df["medical_history"].value_counts().index
)
plt.title("Medical History Analysis")
plt.xlabel("Number of Patients")
plt.ylabel("Medical History")
plt.tight_layout()
plt.savefig("graphs/medical_history.png")
plt.show()
plt.close()

# 5. Medicine Usage Analysis
plt.figure(figsize=(9, 5))
sns.countplot(
    data=df,
    y="medicines",
    order=df["medicines"].value_counts().index
)
plt.title("Medicine Usage Analysis")
plt.xlabel("Number of Patients")
plt.ylabel("Medicines")
plt.tight_layout()
plt.savefig("graphs/medicine_usage.png")
plt.show()
plt.close()

print("All five visualizations created successfully!")
