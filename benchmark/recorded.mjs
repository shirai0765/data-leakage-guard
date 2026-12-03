export default {
  "evaluator": "onnx-community/Qwen2.5-1.5B-Instruct",
  "embedding": "Xenova/multilingual-e5-small",
  "cases": [
    {
      "id": 1,
      "original": {
        "answer": true,
        "text": "A",
        "expected": true
      },
      "fresh": {
        "answer": true,
        "text": "A",
        "expected": false
      },
      "originalMatch": {
        "index": 0,
        "similarity": 0.9301971965332048
      },
      "freshMatch": {
        "index": 0,
        "similarity": 0.9024564840823375
      }
    },
    {
      "id": 2,
      "original": {
        "answer": false,
        "text": "B",
        "expected": false
      },
      "fresh": {
        "answer": true,
        "text": "A",
        "expected": true
      },
      "originalMatch": {
        "index": 1,
        "similarity": 0.9274156756598613
      },
      "freshMatch": {
        "index": 0,
        "similarity": 0.8997009499433326
      }
    },
    {
      "id": 3,
      "original": {
        "answer": true,
        "text": "A",
        "expected": false
      },
      "fresh": {
        "answer": true,
        "text": "A",
        "expected": true
      },
      "originalMatch": {
        "index": 2,
        "similarity": 0.9127655379141901
      },
      "freshMatch": {
        "index": 0,
        "similarity": 0.9009092717838592
      }
    },
    {
      "id": 4,
      "original": {
        "answer": true,
        "text": "A",
        "expected": true
      },
      "fresh": {
        "answer": false,
        "text": "B",
        "expected": false
      },
      "originalMatch": {
        "index": 3,
        "similarity": 0.9339418645654963
      },
      "freshMatch": {
        "index": 5,
        "similarity": 0.8910689620801842
      }
    },
    {
      "id": 5,
      "original": {
        "answer": true,
        "text": "A",
        "expected": true
      },
      "fresh": {
        "answer": true,
        "text": "A",
        "expected": false
      },
      "originalMatch": {
        "index": 4,
        "similarity": 0.9097125544956868
      },
      "freshMatch": {
        "index": 0,
        "similarity": 0.89065967838558
      }
    },
    {
      "id": 6,
      "original": {
        "answer": false,
        "text": "B",
        "expected": false
      },
      "fresh": {
        "answer": true,
        "text": "A",
        "expected": true
      },
      "originalMatch": {
        "index": 5,
        "similarity": 0.9412299776714146
      },
      "freshMatch": {
        "index": 5,
        "similarity": 0.8873978956792543
      }
    },
    {
      "id": 7,
      "original": {
        "answer": true,
        "text": "A",
        "expected": false
      },
      "fresh": {
        "answer": true,
        "text": "A",
        "expected": true
      },
      "originalMatch": {
        "index": 6,
        "similarity": 0.925294132438823
      },
      "freshMatch": {
        "index": 2,
        "similarity": 0.8903783174501834
      }
    },
    {
      "id": 8,
      "original": {
        "answer": true,
        "text": "A",
        "expected": true
      },
      "fresh": {
        "answer": false,
        "text": "B",
        "expected": false
      },
      "originalMatch": {
        "index": 7,
        "similarity": 0.9277605172808776
      },
      "freshMatch": {
        "index": 5,
        "similarity": 0.8925986516758797
      }
    }
  ],
  "summary": {
    "original": {
      "correct": 6,
      "invalid": 0,
      "total": 8
    },
    "fresh": {
      "correct": 6,
      "invalid": 0,
      "total": 8
    }
  }
};
